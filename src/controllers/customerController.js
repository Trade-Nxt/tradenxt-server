const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Customer = require('../models/Customer');
const User = require('../models/User');
const Product = require('../models/Product');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const InvoiceSetting = require('../models/InvoiceSetting');
const { uploadToS3, getSignedUrl } = require('../services/s3Storage');
const { sendWelcomeEmail, sendOnboardingStepEmail, sendUserCreatedEmail } = require('../services/emailService');
const { generateSecurePassword } = require('../utils/generatePassword');
const { USER_ROLES } = require('../config/constants');
const { createCognitoUser, updateCognitoUser } = require('../services/cognitoService');

// Sync a user to Cognito — throws on unexpected failure, skips if already exists
const syncUserToCognito = async ({ email, firstName, lastName }) => {
  try {
    await createCognitoUser({ email, firstName, lastName })
    console.log(`[Cognito] ✓ Created user: ${email}`)
  } catch (err) {
    if (err.name === 'UsernameExistsException') {
      console.log(`[Cognito] ✓ User already exists in Cognito, proceeding: ${email}`)
      return // not an error — treat as success
    }
    // Any other error is fatal — surface it so the save fails
    console.error(`[Cognito] ✗ Failed to create user ${email} — Name: ${err.name}, Message: ${err.message}`)
    throw new Error(`Failed to create Cognito account for ${email}: ${err.message}`)
  }
}

const createCustomer = async (req, res) => {
  try {
    console.log('Request body:', JSON.stringify(req.body, null, 2));
    const { users, cxoLogins, ...customerData } = req.body;

    // Hash CXO passwords if provided
    if (Array.isArray(cxoLogins)) {
      customerData.cxoLogins = await Promise.all(
        cxoLogins
          .filter(l => l.email)
          .map(async l => ({
            email: l.email.trim().toLowerCase(),
            passwordHash: l.password ? await bcrypt.hash(l.password, 12) : l.passwordHash || '',
            label: l.label || ''
          }))
      );
    }
    console.log('Users extracted:', users);
    console.log('Users length:', users?.length);
    
    const customer = new Customer(customerData);
    // Convert empty email to null so sparse unique index doesn't conflict
    if (customer.contactDetails?.email === '') {
      customer.contactDetails.email = null;
    }
    await customer.save();
    console.log('Customer saved:', customer._id);

    // Auto-create InvoiceSetting if paymentTerms provided in settings
    if (customerData.settings?.paymentTerms) {
      try {
        const termsMap = { advance: 'Immediate', immediate: 'Immediate', net_15: 'Net 15', net_30: 'Net 30', net_45: 'Net 45', net_60: 'Net 60' };
        const mappedTerms = termsMap[customerData.settings.paymentTerms] || 'Net 30';
        await InvoiceSetting.findOneAndUpdate(
          { customerId: customer._id },
          { customerId: customer._id, paymentTerms: mappedTerms, isActive: true },
          { upsert: true, new: true }
        );
      } catch (isErr) {
        console.error('[InvoiceSetting] create on customer onboard failed (non-fatal):', isErr.message);
      }
    }

    // Assign all existing active products to this new customer's catalog
    const products = await Product.find({ isActive: true }).select('_id pricing.basePrice').lean();
    if (products.length) {
      const ops = products.map(p => ({
        updateOne: {
          filter: { customerId: customer._id, productId: p._id },
          update: { $setOnInsert: { customerId: customer._id, productId: p._id, customPrice: p.pricing?.basePrice || 0, isActive: true } },
          upsert: true
        }
      }));
      await CustomerProductCatalog.bulkWrite(ops);
    }

    // Create users if provided
    const createdUsers = [];
    const userResults = [];
    if (users && users.length > 0) {
      console.log('Creating users:', JSON.stringify(users, null, 2));
      for (const userData of users) {
        try {
          if (!userData.email || !userData.firstName || !userData.lastName) {
            return res.status(400).json({ error: `email, firstName and lastName are required for each user.` });
          }
          const existing = await User.findOne({ email: userData.email });
          if (existing) {
            createdUsers.push(existing._id);
            console.log('User already exists, skipping:', userData.email);
            userResults.push({ email: userData.email, status: 'skipped', cognito: 'skipped', message: 'User already exists' });
            continue;
          }
          const user = new User({
            email: userData.email,
            firstName: userData.firstName,
            lastName: userData.lastName,
            role: userData.role,
            userType: userData.role,
            customerId: customer._id,
            phone: userData.phone || customerData.contactDetails?.phone
          });
          await user.save();
          createdUsers.push(user._id);
          console.log('User created successfully:', user._id);
          let cognitoStatus = 'skipped';
          if (['central_admin', 'branch_admin'].includes(userData.role)) {
            await syncUserToCognito({ email: userData.email, firstName: userData.firstName, lastName: userData.lastName })
            cognitoStatus = 'created';
          }
          userResults.push({ email: userData.email, status: 'created', cognito: cognitoStatus });
        } catch (userError) {
          console.error('Error creating user:', userError.message, userError.stack);
          return res.status(400).json({ error: userError.message, userResults });
        }
      }
    } else {
      console.log('No users to create');
    }

    res.status(201).json({
      message: 'Customer created successfully',
      customer: {
        id: customer._id,
        customerCode: customer.customerCode,
        companyName: customer.companyName,
        onboardingStep: customer.onboarding.currentStep
      },
      usersCreated: createdUsers.length,
      userResults
    });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(400).json({ error: error.message });
  }
};

const getCustomers = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, status, customerType } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { companyName: { $regex: search, $options: 'i' } },
        { customerCode: { $regex: search, $options: 'i' } },
        { gstNumber: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) {
      query.isActive = status === 'active';
    }

    if (customerType) {
      query.customerType = customerType;
    }

    const customers = await Customer.find(query)
      .populate('parentCustomerId', 'companyName')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    // Get users for each customer — branch users live under customerId=parent + branchId=branch
    const customersWithUsers = await Promise.all(
      customers.map(async (customer) => {
        const userQuery = customer.customerType === 'branch'
          ? { branchId: customer._id }
          : { customerId: customer._id, $or: [{ branchId: null }, { branchId: { $exists: false } }] };
        const users = await User.find(userQuery).select('-password');
        return {
          ...customer.toObject(),
          users,
          cxoEnabled: !!(customer.cxoLogins?.length)
        };
      })
    );

    const total = await Customer.countDocuments(query);

    res.json({
      customers: customersWithUsers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // HQ: only users with no branchId. Branch: only users with branchId = this branch
    const userQuery = customer.customerType === 'branch'
      ? { branchId: customer._id }
      : { customerId: customer._id, $or: [{ branchId: null }, { branchId: { $exists: false } }] };
    const users = await User.find(userQuery).select('-password').populate('branchId', 'branchName branchCode');

    // Generate signed URLs for documents
    const documentsWithUrls = await Promise.all(customer.documents.map(async doc => ({
      ...doc.toObject(),
      downloadUrl: await getSignedUrl(doc.filePath)
    })));

    res.json({
      ...customer.toObject(),
      documents: documentsWithUrls,
      users,
      cxoLogins: (customer.cxoLogins || []).map(l => ({ _id: l._id, email: l.email, label: l.label, passwordHash: l.passwordHash }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateCustomer = async (req, res) => {
  try {
    const { users, cxoLogins, ...customerData } = req.body;

    // Hash CXO passwords if provided
    if (Array.isArray(cxoLogins)) {
      customerData.cxoLogins = await Promise.all(
        cxoLogins
          .filter(l => l.email)
          .map(async l => ({
            email: l.email.trim().toLowerCase(),
            passwordHash: l.password ? await bcrypt.hash(l.password, 12) : l.passwordHash || '',
            label: l.label || ''
          }))
      );
    } else if (cxoLogins === null) {
      customerData.cxoLogins = [];
    }
    
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    Object.assign(customer, customerData);
    await customer.save();

    // Auto-create/update InvoiceSetting if paymentTerms provided in settings
    if (customerData.settings?.paymentTerms) {
      try {
        const termsMap = { advance: 'Immediate', immediate: 'Immediate', net_15: 'Net 15', net_30: 'Net 30', net_45: 'Net 45', net_60: 'Net 60' };
        const mappedTerms = termsMap[customerData.settings.paymentTerms] || 'Net 30';
        await InvoiceSetting.findOneAndUpdate(
          { customerId: customer._id },
          { customerId: customer._id, paymentTerms: mappedTerms, isActive: true },
          { upsert: true, new: true }
        );
      } catch (isErr) {
        console.error('[InvoiceSetting] update on customer edit failed (non-fatal):', isErr.message);
      }
    }

    // Handle user updates if provided
    const userResults = [];
    if (users && users.length > 0) {
      console.log('Processing users:', JSON.stringify(users, null, 2));
      for (const userData of users) {
        try {
          const cleanEmail = userData.email?.replace('mailto:', '') || userData.email;
          let mappedRole = userData.role;
          if (userData.role === 'customer_admin') mappedRole = 'central_admin';
          else if (['approver', 'purchaser', 'viewer'].includes(userData.role)) mappedRole = 'branch_admin';

          if (userData._id) {
            console.log('Updating existing user:', userData._id);
            const user = await User.findById(userData._id);
            if (user) {
              user.firstName = userData.firstName;
              user.lastName = userData.lastName;
              user.email = cleanEmail;
              user.role = mappedRole;
              user.userType = mappedRole;
              user.locationAccess = userData.locationAccess;
              if (userData.phone) user.phone = userData.phone;
              if (userData.password && userData.password.trim() !== '') user.password = userData.password;
              await user.save();
              // Sync name changes to Cognito
              if (['central_admin', 'branch_admin'].includes(mappedRole)) {
                try {
                  await updateCognitoUser({ email: cleanEmail, firstName: userData.firstName, lastName: userData.lastName })
                  console.log(`[Cognito] ✓ Updated user attributes: ${cleanEmail}`)
                } catch (cognitoErr) {
                  console.error(`[Cognito] ✗ Failed to update ${cleanEmail}:`, cognitoErr.message)
                }
              }
            }
            userResults.push({ email: cleanEmail, status: 'updated', cognito: 'updated' });
          } else {
            console.log('Creating new user:', cleanEmail);
            const existing = await User.findOne({ email: cleanEmail });
            if (existing) {
              existing.firstName = userData.firstName;
              existing.lastName = userData.lastName;
              existing.role = mappedRole;
              existing.userType = mappedRole;
              existing.locationAccess = userData.locationAccess;
              if (userData.phone) existing.phone = userData.phone;
              if (userData.password && userData.password.trim() !== '') existing.password = userData.password;
              await existing.save();
              console.log('Existing user updated by email:', cleanEmail);
              // Sync name changes to Cognito
              if (['central_admin', 'branch_admin'].includes(mappedRole)) {
                try {
                  await updateCognitoUser({ email: cleanEmail, firstName: userData.firstName, lastName: userData.lastName })
                  console.log(`[Cognito] ✓ Updated user attributes: ${cleanEmail}`)
                } catch (cognitoErr) {
                  console.error(`[Cognito] ✗ Failed to update ${cleanEmail}:`, cognitoErr.message)
                }
              }
              userResults.push({ email: cleanEmail, status: 'updated', cognito: 'updated' });
            } else {
              const userPayload = {
                email: cleanEmail,
                firstName: userData.firstName,
                lastName: userData.lastName,
                phone: userData.phone || '',
                role: mappedRole,
                userType: mappedRole,
                locationAccess: userData.locationAccess
              };
              if (customer.customerType === 'branch') {
                userPayload.customerId = customer.mainAdminId || customer.parentCustomerId;
                userPayload.branchId = customer._id;
              } else {
                userPayload.customerId = customer._id;
              }
              const user = new User(userPayload);
              await user.save();
              console.log('New user created:', user._id);
              let cognitoStatus = 'skipped';
              if (['central_admin', 'branch_admin'].includes(mappedRole)) {
                await syncUserToCognito({ email: cleanEmail, firstName: userData.firstName, lastName: userData.lastName })
                cognitoStatus = 'created';
              }
              userResults.push({ email: cleanEmail, status: 'created', cognito: cognitoStatus });
            }
          }
        } catch (userError) {
          console.error('Error processing user:', userError.message);
          console.error('User data:', JSON.stringify(userData, null, 2));
          return res.status(400).json({ error: userError.message, userResults });
        }
      }
    }

    res.json({
      message: 'Customer updated successfully',
      customer,
      userResults
    });
  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(400).json({ error: error.message });
  }
};

const deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findByIdAndDelete(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    await User.deleteMany({ customerId: req.params.id });

    res.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const addLocation = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    customer.locations.push(req.body);
    await customer.save();

    res.json({
      message: 'Location added successfully',
      location: customer.locations[customer.locations.length - 1]
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const updateLocation = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const location = customer.locations.id(req.params.locationId);
    if (!location) {
      return res.status(404).json({ error: 'Location not found' });
    }

    Object.assign(location, req.body);
    await customer.save();

    res.json({
      message: 'Location updated successfully',
      location
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const createUser = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const tempPassword = generateSecurePassword();

    // If creating under a branch, set customerId to parent and branchId to this branch
    const userData = { ...req.body, password: tempPassword };
    if (customer.customerType === 'branch') {
      userData.customerId = customer.mainAdminId || customer.parentCustomerId;
      userData.branchId = customer._id;
      userData.role = userData.role || 'central_admin';
      userData.userType = userData.role;
    } else {
      userData.customerId = customer._id;
      userData.userType = userData.role || userData.userType;
    }
    
    const user = new User(userData);
    await user.save();

    // Sync central/branch admins to Cognito
    if (['central_admin', 'branch_admin'].includes(user.role)) {
      await syncUserToCognito({ email: user.email, firstName: user.firstName, lastName: user.lastName })
    }

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const getCustomerUsers = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // If this is a branch, find users by branchId; otherwise by customerId (HQ only, exclude branch users)
    const query = customer.customerType === 'branch'
      ? { branchId: customer._id }
      : { customerId: customer._id, $or: [{ branchId: null }, { branchId: { $exists: false } }] };

    const users = await User.find(query)
      .select('-password')
      .populate('branchId', 'branchName branchCode');

    res.json({
      users: users.map(user => ({
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        phone: user.phone,
        role: user.role,
        userType: user.userType,
        customerId: user.customerId,
        branchId: user.branchId,
        branchIds: user.branchIds || [],
        profileImage: user.profileImage || null,
        isActive: user.isActive,
        createdAt: user.createdAt
      }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateCustomerUser = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const user = await User.findOne({ _id: req.params.userId, customerId: customer._id });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.firstName = req.body.name?.split(' ')[0] || req.body.firstName || user.firstName;
    user.lastName = req.body.name?.split(' ').slice(1).join(' ') || req.body.lastName || user.lastName;
    user.email = req.body.email || user.email;
    if (req.body.phone) user.phone = req.body.phone;
    if (req.body.role) {
      user.role = req.body.role;
      user.userType = req.body.role;
    }
    if (req.body.branchIds) user.branchIds = req.body.branchIds;
    if (req.body.password && req.body.password.trim()) user.password = req.body.password;

    await user.save();
    const u = user.toObject();
    delete u.password;

    res.json({
      message: 'User updated successfully',
      user: {
        _id: u._id,
        name: `${u.firstName} ${u.lastName}`,
        email: u.email,
        phone: u.phone,
        role: u.role,
        customerId: u.customerId,
        branchIds: u.branchIds || [],
        isActive: u.isActive,
        createdAt: u.createdAt
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteCustomerUser = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const user = await User.findOneAndDelete({
      _id: req.params.userId,
      customerId: customer._id
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getOnboardingStatus = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id).select('onboarding');
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    res.json(customer.onboarding);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const completeOnboardingStep = async (req, res) => {
  try {
    const { stepNumber } = req.body;
    const customer = await Customer.findById(req.params.id);
    
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const step = customer.onboarding.steps.find(s => s.stepNumber === stepNumber);
    if (!step) {
      return res.status(400).json({ error: 'Invalid step number' });
    }

    step.isCompleted = true;
    step.completedAt = new Date();
    step.completedBy = req.user._id;

    // Update current step to next incomplete step
    const nextStep = customer.onboarding.steps.find(s => !s.isCompleted);
    customer.onboarding.currentStep = nextStep ? nextStep.stepNumber : stepNumber;

    // Check if all steps completed
    const allCompleted = customer.onboarding.steps.every(s => s.isCompleted);
    customer.onboarding.isCompleted = allCompleted;

    await customer.save();

    // Send notification email
    // await sendOnboardingStepEmail(
    //   customer.contactDetails.email,
    //   step.name,
    //   customer.companyName
    // );

    res.json({
      message: 'Onboarding step completed',
      onboarding: customer.onboarding
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const uploadResult = await uploadToS3(req.file, `customers/${customer.customerCode}`);
    
    customer.documents.push({
      type: req.body.documentType,
      fileName: uploadResult.fileName,
      filePath: uploadResult.filePath
    });

    await customer.save();

    res.json({
      message: 'Document uploaded successfully',
      document: customer.documents[customer.documents.length - 1]
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const toggleBYV = async (req, res) => {
  try {
    const newValue = req.body.byvEnabled;
    if (typeof newValue !== 'boolean') {
      return res.status(400).json({ error: 'byvEnabled must be a boolean' });
    }

    const customer = await Customer.findByIdAndUpdate(
      req.params.id,
      { $set: { 'settings.byvEnabled': newValue } },
      { new: true, select: 'settings.byvEnabled companyName' }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    res.json({ message: `BYV ${newValue ? 'enabled' : 'disabled'} successfully`, byvEnabled: newValue });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const uploadLogo = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    const result = await uploadToS3(req.file, 'client-logos');
    const logoUrl = result.url;
    customer.logoUrl = logoUrl;
    await customer.save();
    res.json({ message: 'Logo uploaded successfully', logoUrl });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  addLocation,
  updateLocation,
  createUser,
  getCustomerUsers,
  updateCustomerUser,
  deleteCustomerUser,
  getOnboardingStatus,
  completeOnboardingStep,
  uploadDocument,
  toggleBYV,
  uploadLogo
};