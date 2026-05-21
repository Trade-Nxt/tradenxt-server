const Vendor = require('../models/Vendor');
const User = require('../models/User');
const VendorMapping = require('../models/VendorMapping');
const VendorCatalogRequest = require('../models/VendorCatalogRequest');
const { generateSecurePassword } = require('../utils/generatePassword');
const { sendEmail } = require('../services/emailService');
const { USER_ROLES } = require('../config/constants');

// Central Admin onboards a private vendor under their company
exports.onboardVendor = async (req, res) => {
  try {
    const { companyName, contactDetails, addresses, categories, settings } = req.body;
    const ownerClientId = req.byvCustomerId;

    const vendorPayload = {
      companyName,
      gstin: req.body.gstNumber || undefined,
      pan: req.body.panNumber || undefined,
      ownerType: 'client',
      ownerClientId,
      contactPerson: {
        name: contactDetails?.primaryContact || '',
        email: contactDetails?.email || '',
        phone: contactDetails?.phone || '',
      },
      secondaryContact: {
        phone: contactDetails?.alternatePhone || '',
      },
      bankDetails: {
        accountName: req.body.bankDetails?.accountHolderName || '',
        accountNumber: req.body.bankDetails?.accountNumber || '',
        ifscCode: req.body.bankDetails?.ifscCode || '',
        bankName: req.body.bankDetails?.bankName || '',
        accountType: req.body.bankDetails?.accountType || 'current',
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
      isActive: settings?.isActive !== false,
      status: settings?.isActive !== false ? 'active' : 'created',
      portalAccess: settings?.portalAccess || false,
      leadTimeDays: (categories || []).length > 0 ? categories[0].leadTimeDays || 7 : 7,
    };

    const vendor = new Vendor(vendorPayload);
    await vendor.save();

    // Auto-create VendorMapping
    try {
      const mappingCategories = (categories || []).map(c => c.categoryId).filter(Boolean).map(id => ({ categoryId: id, isActive: true }));
      await VendorMapping.create({
        vendorId: vendor._id,
        categories: mappingCategories,
        serviceableLocations: { allIndia: true },
        isActive: true,
        leadTimeDays: vendorPayload.leadTimeDays || 7,
      });
    } catch (mappingErr) {
      console.error('[BYV VendorMapping] Failed to create (non-fatal):', mappingErr.message);
    }

    let credentialsSent = false;
    let userCreationError = null;
    let generatedPassword = null;

    if (settings?.portalAccess && contactDetails?.email) {
      try {
        const vendorEmail = contactDetails.email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: vendorEmail });
        if (existingUser) {
          userCreationError = 'A user with this email already exists. Vendor created but portal login was not set up.';
        } else {
          const vendorPassword = settings.password || generateSecurePassword(10);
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
          credentialsSent = true;
          // Store plain-text password for response (only returned in non-production)
          generatedPassword = vendorPassword;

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
            console.error('[BYV] Email sending failed (non-critical):', emailError.message);
          }
        }
      } catch (userError) {
        userCreationError = `Vendor created but portal user setup failed: ${userError.message}`;
      }
    }

    res.status(201).json({
      success: true,
      message: userCreationError || 'Vendor onboarded successfully',
      data: {
        vendor: { id: vendor._id, vendorCode: vendor.vendorCode, companyName: vendor.companyName },
        credentialsSent,
        userCreationError: userCreationError || null,
        // Only returned outside production — use this to log in to the vendor portal
        portalCredentials: credentialsSent && process.env.NODE_ENV !== 'production' ? {
          email: contactDetails.email,
          password: generatedPassword,
          portalUrl: process.env.VENDOR_PORTAL_URL || 'http://localhost:5174'
        } : null
      }
    });
  } catch (error) {
    console.error('[BYV] Error onboarding vendor:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

// Central Admin lists their own private vendors
exports.listMyVendors = async (req, res) => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    const filter = { ownerType: 'client', ownerClientId: req.byvCustomerId };

    if (search) {
      filter.$and = [
        { ownerType: 'client', ownerClientId: req.byvCustomerId },
        { $or: [
          { companyName: { $regex: search, $options: 'i' } },
          { vendorCode: { $regex: search, $options: 'i' } },
        ]}
      ];
      delete filter.ownerType;
      delete filter.ownerClientId;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [vendors, total] = await Promise.all([
      Vendor.find(filter).populate('categories', 'name').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Vendor.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: vendors,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Central Admin views pending catalog/rate card uploads from their vendors
exports.getApprovalQueue = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    // Find all vendor IDs owned by this client
    const myVendors = await Vendor.find({ ownerType: 'client', ownerClientId: req.byvCustomerId }).select('_id');
    const vendorIds = myVendors.map(v => v._id);

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [requests, total] = await Promise.all([
      VendorCatalogRequest.find({ vendorId: { $in: vendorIds }, status: 'pending' })
        .populate('vendorId', 'companyName vendorCode')
        .populate('uploadedBy', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      VendorCatalogRequest.countDocuments({ vendorId: { $in: vendorIds }, status: 'pending' }),
    ]);

    res.json({
      success: true,
      data: requests,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Central Admin approves a catalog upload — scoped to their vendors only
exports.approveRequest = async (req, res) => {
  try {
    const request = await VendorCatalogRequest.findById(req.params.id).populate('vendorId');
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });

    // Scope check: vendor must belong to this client
    const vendorOwner = request.vendorId?.ownerClientId?.toString();
    if (vendorOwner !== req.byvCustomerId.toString()) {
      return res.status(403).json({ success: false, error: 'Access denied. This vendor does not belong to your company.' });
    }

    request.status = 'approved';
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.reviewNotes = req.body.notes || '';
    await request.save();

    res.json({ success: true, message: 'Catalog approved successfully', data: request });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Central Admin rejects a catalog upload — scoped to their vendors only
exports.rejectRequest = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ success: false, error: 'Rejection reason is required' });

    const request = await VendorCatalogRequest.findById(req.params.id).populate('vendorId');
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });

    const vendorOwner = request.vendorId?.ownerClientId?.toString();
    if (vendorOwner !== req.byvCustomerId.toString()) {
      return res.status(403).json({ success: false, error: 'Access denied. This vendor does not belong to your company.' });
    }

    request.status = 'rejected';
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.reviewNotes = reason;
    await request.save();

    res.json({ success: true, message: 'Catalog rejected', data: request });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
