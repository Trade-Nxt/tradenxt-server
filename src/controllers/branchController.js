const Customer = require('../models/Customer');
const User = require('../models/User');
const Budget = require('../models/Budget');
const bcrypt = require('bcryptjs');
const { logAudit } = require('../services/auditService');

// Create branch
const createBranch = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { branchName, contactDetails, addresses, initialBudget, mainCustomerId,
            gstin, gstNumber, gstTradeName, panNumber, billToAddress, shipToAddress,
            locations, settings, users } = req.body;

    // For admin users without customer ID, use first available customer or create demo data
    let targetCustomerId = customerId || mainCustomerId;
    
    if (!targetCustomerId) {
      const firstCustomer = await Customer.findOne({ customerType: 'main_admin' });
      if (firstCustomer) {
        targetCustomerId = firstCustomer._id;
      } else {
        return res.status(400).json({ error: 'No main customer found. Please create a customer first.' });
      }
    }

    // Verify main customer exists
    const mainCustomer = await Customer.findById(targetCustomerId);
    if (!mainCustomer) {
      return res.status(404).json({ error: 'Main customer not found' });
    }

    // Check for duplicate email
    if (contactDetails?.email) {
      const existingCustomer = await Customer.findOne({ 'contactDetails.email': contactDetails.email });
      if (existingCustomer) {
        return res.status(400).json({ error: 'Email already exists. Please use a different email.' });
      }
    }

    // Check for duplicate GSTIN
    if (gstin) {
      const duplicate = await Customer.findOne({ gstin: gstin.toUpperCase() });
      if (duplicate) {
        return res.status(400).json({ error: 'A branch with this GSTIN already exists' });
      }
    }

    // Create branch
    const branch = new Customer({
      companyName: branchName,
      branchName,
      customerType: 'branch',
      parentCustomerId: targetCustomerId,
      mainAdminId: targetCustomerId,
      contactDetails,
      addresses,
      gstin:         gstin ? gstin.toUpperCase() : undefined,
      gstNumber:     gstNumber || (gstin ? gstin.toUpperCase() : undefined),
      gstTradeName:  gstTradeName || '',
      panNumber:     panNumber || '',
      billToAddress: billToAddress || {},
      shipToAddress: shipToAddress || {},
      locations:     Array.isArray(locations) ? locations : [],
      settings:      settings || {},
      isActive: true
    });

    await branch.save();

    // Create users if provided
    if (Array.isArray(users) && users.length > 0) {
      for (const u of users) {
        if (!u.email) continue;
        if (!u.password || !u.password.trim()) continue;
        const exists = await User.findOne({ email: u.email });
        if (exists) continue;
        const userRole = u.role || 'central_admin';
        const newUser = new User({
          email: u.email,
          password: u.password,
          firstName: u.firstName,
          lastName: u.lastName,
          phone: u.phone,
          role: userRole,
          userType: userRole,
          customerId: branch.mainAdminId,
          branchId: branch._id,
          canApproveOrders: userRole === 'central_admin',
          canCreateBranches: false,
          isActive: true,
        });
        await newUser.save();
      }
    }

    // Create initial budget if provided
    if (initialBudget && initialBudget > 0) {
      const budget = new Budget({
        customerId: mainCustomer._id,
        branchId: branch._id,
        budgetType: 'branch',
        allocatedAmount: initialBudget,
        usedAmount: 0,
        period: 'monthly',
        startDate: new Date(),
        endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        allocatedBy: req.user._id,
        isActive: true
      });
      await budget.save();
    }

    res.status(201).json({ 
      message: 'Branch created successfully', 
      branch 
    });

    // Audit: branch created (after response so it's non-blocking)
    logAudit({
      customerId: targetCustomerId,
      branchId: branch._id,
      actor: req.user,
      category: 'branch',
      action: 'branch.created',
      description: `Branch "${branchName}" created under client`,
      entityType: 'branch',
      entityId: branch._id,
      entityRef: branch.branchCode,
      metadata: { branchName, gstin: gstin || null, contactEmail: contactDetails?.email || null }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Get all branches for a customer
const getBranches = async (req, res) => {
  try {
    const { customerId } = req.params;
    
    let query = { customerType: 'branch' };
    
    // If customerId is provided, filter by parent
    if (customerId) {
      query.parentCustomerId = customerId;
    } else if (req.user && req.user.role !== 'super_admin') {
      // Scope to the authenticated user's company
      const userCustomerId = req.user.customerId?._id || req.user.customerId;
      if (userCustomerId) {
        query.parentCustomerId = userCustomerId;
      }
    }
    
    const { page = 1, limit = 10, search } = req.query;

    if (search) {
      query.$or = [
        { branchName: { $regex: search, $options: 'i' } },
        { branchCode: { $regex: search, $options: 'i' } }
      ];
    }

    const branchDocs = await Customer.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Customer.countDocuments(query);

    // Attach users to each branch
    const branches = await Promise.all(
      branchDocs.map(async (branch) => {
        const users = await User.find({ branchId: branch._id }).select('-password');
        return { ...branch.toObject(), users };
      })
    );

    res.json({
      branches,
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

// Get branch by ID
const getBranchById = async (req, res) => {
  try {
    const { id } = req.params;

    const branch = await Customer.findOne({
      _id: id,
      customerType: 'branch'
    }).populate('parentCustomerId');

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    res.json({ branch });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Update branch
const updateBranch = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };
    const usersToSync = req.body.users || [];

    // Prevent changing critical fields
    delete updates.customerType;
    delete updates.parentCustomerId;
    delete updates.mainAdminId;
    delete updates.branchCode;
    delete updates.users; // users are managed separately

    const branch = await Customer.findOne({ _id: id, customerType: 'branch' });
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // GSTIN duplicate check (exclude current branch)
    if (updates.gstin) {
      updates.gstin = updates.gstin.toUpperCase();
      const duplicate = await Customer.findOne({
        gstin: updates.gstin,
        _id: { $ne: id }
      });
      if (duplicate) {
        return res.status(400).json({ error: 'A branch with this GSTIN already exists' });
      }
    }

    // Merge billToAddress field-by-field instead of replacing
    if (updates.billToAddress) {
      updates.billToAddress = {
        ...(branch.billToAddress ? branch.billToAddress.toObject() : {}),
        ...updates.billToAddress
      };
    }

    // Merge shipToAddress field-by-field instead of replacing
    if (updates.shipToAddress) {
      updates.shipToAddress = {
        ...(branch.shipToAddress ? branch.shipToAddress.toObject() : {}),
        ...updates.shipToAddress
      };
    }

    // Apply all updates
    Object.assign(branch, updates);
    await branch.save();

    // Sync users: create new ones, update existing ones
    if (Array.isArray(usersToSync)) {
      for (const u of usersToSync) {
        if (!u.email) continue;
        const exists = await User.findOne({ email: u.email });
        if (exists) {
          // Update mutable fields on existing user
          if (u.firstName) exists.firstName = u.firstName;
          if (u.lastName) exists.lastName = u.lastName;
          if (u.phone) exists.phone = u.phone;
          await exists.save();
          continue;
        }
        if (!u.password || !u.password.trim()) continue;
        const userRole = u.role || 'central_admin';
        const newUser = new User({
          email: u.email,
          password: u.password,
          firstName: u.firstName,
          lastName: u.lastName,
          phone: u.phone,
          role: userRole,
          userType: userRole,
          customerId: branch.mainAdminId,
          branchId: branch._id,
          canApproveOrders: userRole === 'central_admin',
          canCreateBranches: false,
          isActive: true,
        });
        await newUser.save();
      }
    }

    res.json({ message: 'Branch updated successfully', branch });

    // Audit: branch updated
    const changedFields = Object.keys(updates);
    logAudit({
      customerId: branch.parentCustomerId || branch.mainAdminId,
      branchId: branch._id,
      actor: req.user,
      category: 'branch',
      action: 'branch.updated',
      description: `Branch "${branch.branchName}" updated — fields: ${changedFields.join(', ')}`,
      entityType: 'branch',
      entityId: branch._id,
      entityRef: branch.branchCode,
      metadata: { changedFields }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Delete branch
const deleteBranch = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if branch has active orders
    const Order = require('../models/Order');
    const activeOrders = await Order.countDocuments({ 
      branchId: id, 
      status: { $in: ['pending', 'confirmed', 'processing'] }
    });

    if (activeOrders > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete branch with active orders' 
      });
    }

    const branch = await Customer.findOneAndDelete({
      _id: id,
      customerType: 'branch'
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // Deactivate branch users
    await User.updateMany(
      { branchId: id },
      { isActive: false }
    );

    res.json({ message: 'Branch deleted successfully' });

    // Audit: branch deleted
    logAudit({
      customerId: branch.parentCustomerId || branch.mainAdminId,
      branchId: branch._id,
      actor: req.user,
      category: 'branch',
      action: 'branch.deleted',
      description: `Branch "${branch.branchName}" (${branch.branchCode}) deleted`,
      entityType: 'branch',
      entityId: branch._id,
      entityRef: branch.branchCode
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Create branch user
const createBranchUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, password, contactNo, role, departmentName, designation, branchName, branchLocation } = req.body;

    if (!firstName || !lastName) {
      return res.status(400).json({ 
        error: 'firstName and lastName are required' 
      });
    }

    if (!contactNo) {
      return res.status(400).json({ 
        error: 'contactNo is required' 
      });
    }

    // Use provided email or generate from name
    let userEmail = email;
    if (!userEmail) {
      userEmail = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@branch.com`;
    }

    // Check if email already exists
    const existingUser = await User.findOne({ email: userEmail });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists. Please use a different email.' });
    }

    // Verify branch exists
    const branch = await Customer.findOne({
      _id: id,
      customerType: 'branch'
    });

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    // Use provided password or generate temporary one
    const userPassword = password || Math.random().toString(36).slice(-8);

    // Default to central_admin for branch-level users; allow override to branch_admin
    const userRole = role === 'branch_admin' ? 'branch_admin' : 'central_admin';

    // Create user
    const user = new User({
      email: userEmail,
      password: userPassword,
      firstName,
      lastName,
      phone: contactNo,
      role: userRole,
      userType: userRole,
      customerId: branch.mainAdminId,
      branchId: branch._id,
      canApproveOrders: userRole === 'central_admin',
      canCreateBranches: false,
      isActive: true
    });

    await user.save();

    res.status(201).json({
      message: 'Branch user created successfully',
      user: {
        _id: user._id,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt
      }
    });

    // Audit: branch user created
    logAudit({
      customerId: branch.mainAdminId,
      branchId: branch._id,
      actor: req.user,
      category: 'user',
      action: 'user.created',
      description: `User ${firstName} ${lastName} (${userRole.replace('_', ' ')}) created for branch "${branch.branchName || branch.companyName}"`,
      entityType: 'user',
      entityId: user._id,
      entityRef: user.email,
      metadata: { role: userRole, email: userEmail }
    });
  } catch (error) {
    console.error('Error creating branch user:', error);
    res.status(400).json({ error: error.message });
  }
};

module.exports = {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  createBranchUser
};
