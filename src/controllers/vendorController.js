const Vendor = require('../models/Vendor');
const User = require('../models/User');
const VendorMapping = require('../models/VendorMapping');
const { uploadToAzure } = require('../services/fileUpload');
const { generateSecurePassword } = require('../utils/generatePassword');
const { sendEmail } = require('../services/emailService');
const { USER_ROLES } = require('../config/constants');

// Create new vendor (onboarding)
exports.createVendor = async (req, res) => {
  try {
    const { companyName, gstNumber, panNumber, contactDetails, bankDetails, addresses, categories, settings } = req.body;

    // Map frontend payload to Vendor model shape
    const vendorPayload = {
      companyName,
      gstin: gstNumber || undefined,
      pan: panNumber || undefined,
      contactPerson: {
        name: contactDetails?.primaryContact || '',
        email: contactDetails?.email || '',
        phone: contactDetails?.phone || '',
      },
      secondaryContact: {
        phone: contactDetails?.alternatePhone || '',
      },
      bankDetails: {
        accountName: bankDetails?.accountHolderName || '',
        accountNumber: bankDetails?.accountNumber || '',
        ifscCode: bankDetails?.ifscCode || '',
        bankName: bankDetails?.bankName || '',
        accountType: bankDetails?.accountType || 'current',
      },
      address: {
        addressLine1: addresses?.registered?.street || '',
        city: addresses?.registered?.city || '',
        state: addresses?.registered?.state || '',
        pincode: addresses?.registered?.pincode || '',
        country: addresses?.registered?.country || 'India',
      },
      warehouseAddress: {
        addressLine1: addresses?.warehouse?.street || '',
        city: addresses?.warehouse?.city || '',
        state: addresses?.warehouse?.state || '',
        pincode: addresses?.warehouse?.pincode || '',
        country: addresses?.warehouse?.country || 'India',
      },
      categories: (categories || []).map(c => c.categoryId).filter(Boolean),
      paymentTerms: settings?.paymentTerms || 'net_30',
      creditDays: settings?.creditDays || 30,
      preferredDeliveryDays: settings?.preferredDeliveryDays || ['Mon','Tue','Wed','Thu','Fri'],
      isActive: settings?.isActive !== false,
      status: settings?.isActive !== false ? 'active' : 'created',
      portalAccess: settings?.portalAccess || false,
      leadTimeDays: (categories || []).length > 0 ? categories[0].leadTimeDays || 7 : 7,
    };

    const vendor = new Vendor(vendorPayload);
    await vendor.save();

    // Auto-create VendorMapping so this vendor is eligible for order routing
    try {
      const mappingCategories = (categories || []).map(c => c.categoryId).filter(Boolean).map(id => ({ categoryId: id, isActive: true }));
      await VendorMapping.create({
        vendorId: vendor._id,
        categories: mappingCategories,
        serviceableLocations: { allIndia: true },
        isActive: true,
        leadTimeDays: vendorPayload.leadTimeDays || 7,
      });
      console.log(`[VendorMapping] Created for vendor ${vendor._id}`);
    } catch (mappingErr) {
      console.error('[VendorMapping] Failed to create (non-fatal):', mappingErr.message);
    }

    let credentialsSent = false;
    let userCreationError = null;

    // If portal access enabled, create user and send credentials
    if (settings?.portalAccess && contactDetails?.email) {
      try {
        // Check if user already exists
        const vendorEmail = contactDetails.email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: vendorEmail });
        if (existingUser) {
          userCreationError = 'A user with this email already exists. Vendor created but portal login was not set up.';
        } else {
          // Use admin-provided password, or fall back to auto-generated
          const vendorPassword = settings.password || generateSecurePassword(10);
          console.log(`[Vendor Portal] Creating user for ${contactDetails.email}, password provided: ${!!settings.password}`);
          const nameParts = (contactDetails.primaryContact || 'Vendor User').split(' ');

          const user = new User({
            email: vendorEmail,
            password: vendorPassword,
            firstName: nameParts[0] || 'Vendor',
            lastName: nameParts.slice(1).join(' ') || 'User',
            phone: contactDetails.phone || '',
            role: USER_ROLES.VENDOR,
            userType: 'vendor',
            vendorId: vendor._id,
            isActive: true,
          });
          await user.save();
          console.log(`[Vendor Portal] User created successfully for ${contactDetails.email}, userId: ${user._id}`);
          credentialsSent = true;

          // Send credentials email — non-blocking, failure won't affect user creation
          try {
            const portalUrl = process.env.VENDOR_PORTAL_URL || 'https://vendor.tradenxt.com';
            const passwordDisplay = settings.password ? '(the password set by your admin)' : vendorPassword;
            await sendEmail(
              contactDetails.email,
              'Welcome to TradeNXT Vendor Portal - Your Login Credentials',
              `<h2>Welcome to TradeNXT Vendor Portal!</h2>
              <p>Dear ${contactDetails.primaryContact},</p>
              <p>Your vendor account for <strong>${companyName}</strong> has been created.</p>
              <h3>Login Credentials:</h3>
              <p><strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
              <p><strong>Email:</strong> ${contactDetails.email}</p>
              <p><strong>Password:</strong> ${passwordDisplay}</p>
              <p><strong>Vendor Code:</strong> ${vendor.vendorCode}</p>
              <br/>
              <p>Please log in and change your password at your earliest convenience.</p>
              <p>Best regards,<br/>TradeNXT Team</p>`
            );
          } catch (emailError) {
            console.error('Email sending failed (non-critical):', emailError.message);
          }
        }
      } catch (userError) {
        console.error('Failed to create vendor user or send email:', userError.message);
        userCreationError = `Vendor created but portal user setup failed: ${userError.message}`;
      }
    }

    res.status(201).json({
      success: true,
      message: userCreationError || 'Vendor created successfully',
      data: {
        vendor: {
          id: vendor._id,
          vendorCode: vendor.vendorCode,
          companyName: vendor.companyName,
        },
        credentialsSent,
        userCreationError: userCreationError || null,
      }
    });
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

// Get all vendors with filters
exports.getVendors = async (req, res) => {
  try {
    const { status, category, city, state, search, ownerType, page = 1, limit = 20 } = req.query;
    
    const filter = {};
    
    if (status) filter.status = status;
    if (category) filter.categories = category;
    if (city) filter.serviceableCities = city;
    if (state) filter.serviceableStates = state;
    if (ownerType) filter.ownerType = ownerType;
    
    if (search) {
      filter.$or = [
        { companyName: { $regex: search, $options: 'i' } },
        { vendorCode: { $regex: search, $options: 'i' } },
        { 'contactPerson.name': { $regex: search, $options: 'i' } }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const vendors = await Vendor.find(filter)
      .populate('categories', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Vendor.countDocuments(filter);
    
    res.json({
      success: true,
      data: vendors,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get single vendor by ID
exports.getVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id)
      .populate('categories', 'name')
      .populate('verifiedBy', 'firstName lastName email');
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      data: vendor
    });
  } catch (error) {
    console.error('Error fetching vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Update vendor
exports.updateVendor = async (req, res) => {
  try {
    const { companyName, gstNumber, panNumber, contactDetails, bankDetails, addresses, categories, settings } = req.body;

    // Build update payload, mapping frontend shape to model shape
    const update = {};
    if (companyName) update.companyName = companyName;
    if (gstNumber !== undefined) update.gstin = gstNumber || undefined;
    if (panNumber !== undefined) update.pan = panNumber || undefined;
    if (contactDetails) {
      update.contactPerson = {
        name: contactDetails.primaryContact || '',
        email: contactDetails.email || '',
        phone: contactDetails.phone || '',
      };
      update.secondaryContact = { phone: contactDetails.alternatePhone || '' };
    }
    if (bankDetails) {
      update.bankDetails = {
        accountName: bankDetails.accountHolderName || '',
        accountNumber: bankDetails.accountNumber || '',
        ifscCode: bankDetails.ifscCode || '',
        bankName: bankDetails.bankName || '',
        accountType: bankDetails.accountType || 'current',
      };
    }
    if (addresses) {
      update.address = {
        addressLine1: addresses.registered?.street || '',
        city: addresses.registered?.city || '',
        state: addresses.registered?.state || '',
        pincode: addresses.registered?.pincode || '',
        country: addresses.registered?.country || 'India',
      };
      update.warehouseAddress = {
        addressLine1: addresses.warehouse?.street || '',
        city: addresses.warehouse?.city || '',
        state: addresses.warehouse?.state || '',
        pincode: addresses.warehouse?.pincode || '',
        country: addresses.warehouse?.country || 'India',
      };
    }
    if (categories) {
      update.categories = categories.map(c => c.categoryId).filter(Boolean);
    }
    if (settings) {
      if (settings.paymentTerms) update.paymentTerms = settings.paymentTerms;
      if (settings.creditDays !== undefined) update.creditDays = settings.creditDays;
      if (settings.preferredDeliveryDays) update.preferredDeliveryDays = settings.preferredDeliveryDays;
      if (settings.isActive !== undefined) update.isActive = settings.isActive;
      if (settings.portalAccess !== undefined) update.portalAccess = settings.portalAccess;
    }

    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );
    
    if (!vendor) {
      return res.status(404).json({ success: false, error: 'Vendor not found' });
    }
    
    res.json({
      success: true,
      message: 'Vendor updated successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

// Delete vendor
exports.deleteVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findByIdAndDelete(req.params.id);
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }

    // Also delete the associated portal user if exists
    await User.deleteMany({ vendorId: req.params.id, userType: 'vendor' });
    
    res.json({
      success: true,
      message: 'Vendor deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Verify vendor (approve/reject)
exports.verifyVendor = async (req, res) => {
  try {
    const { status, notes } = req.body;
    
    if (!['approved', 'rejected', 'active'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status. Must be approved, rejected, or active'
      });
    }
    
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status,
        verificationNotes: notes,
        verifiedBy: req.user._id,
        verifiedAt: new Date()
      },
      { new: true }
    );
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: `Vendor ${status} successfully`,
      data: vendor
    });
  } catch (error) {
    console.error('Error verifying vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Block vendor
exports.blockVendor = async (req, res) => {
  try {
    const { reason } = req.body;
    
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      {
        status: 'blocked',
        verificationNotes: reason,
        isActive: false
      },
      { new: true }
    );
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Vendor blocked successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error blocking vendor:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Upload vendor document
exports.uploadVendorDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      });
    }
    
    const { type } = req.body;
    
    if (!['gst_certificate', 'pan_card', 'cancelled_cheque', 'agreement', 'other'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid document type'
      });
    }
    
    const fileUrl = await uploadToAzure(req.file, 'vendor-documents');
    
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    vendor.documents.push({
      type,
      fileName: req.file.originalname,
      filePath: fileUrl
    });
    
    await vendor.save();
    
    res.json({
      success: true,
      message: 'Document uploaded successfully',
      data: vendor
    });
  } catch (error) {
    console.error('Error uploading document:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

// Get vendor statistics
exports.getVendorStats = async (req, res) => {
  try {
    const stats = await Vendor.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);
    
    const totalVendors = await Vendor.countDocuments();
    const activeVendors = await Vendor.countDocuments({ isActive: true });
    
    res.json({
      success: true,
      data: {
        total: totalVendors,
        active: activeVendors,
        byStatus: stats
      }
    });
  } catch (error) {
    console.error('Error fetching vendor stats:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
