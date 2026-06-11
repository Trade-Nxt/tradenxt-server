const Vendor = require('../models/Vendor');
const User = require('../models/User');
const Customer = require('../models/Customer');
const VendorMapping = require('../models/VendorMapping');
const VendorCatalogRequest = require('../models/VendorCatalogRequest');
const VendorRequest = require('../models/VendorRequest');
const { USER_ROLES } = require('../config/constants');
const { sendEmail } = require('../services/emailService');
const { generateSecurePassword } = require('../utils/generatePassword');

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

    // Auto-create InvoiceSetting if payment terms are decided
    if (settings?.paymentTerms && settings.paymentTerms !== 'not_decided') {
      try {
        const InvoiceSetting = require('../models/InvoiceSetting');
        const termsMap = { advance: 'Immediate', immediate: 'Immediate', net_15: 'Net 15', net_30: 'Net 30', net_45: 'Net 45', net_60: 'Net 60' };
        const mappedTerms = termsMap[settings.paymentTerms] || 'Net 30';
        await InvoiceSetting.findOneAndUpdate(
          { customerId: ownerClientId, vendorId: vendor._id },
          { customerId: ownerClientId, vendorId: vendor._id, paymentTerms: mappedTerms, isActive: true },
          { upsert: true, new: true }
        );
      } catch (isErr) {
        console.error('[BYV InvoiceSetting] Failed to create (non-fatal):', isErr.message);
      }
    }

    // Create vendor User record with generated username (no password yet)
    let username = null;
    try {
      const client = await Customer.findById(ownerClientId).select('companyName');
      const prefix = (client?.companyName || 'vendor').split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
      // Use a loop to guarantee a unique username even if prior creations failed
      let count = await User.countDocuments({ vendorClientId: ownerClientId, userType: 'vendor' });
      let candidate = `${prefix}-ven${String(count + 1).padStart(4, '0')}`;
      while (await User.exists({ username: candidate })) {
        count++;
        candidate = `${prefix}-ven${String(count + 1).padStart(4, '0')}`;
      }
      username = candidate;
      const nameParts = (contactDetails?.primaryContact || 'Vendor User').split(' ');
      const user = new User({
        username,
        email: contactDetails?.email ? contactDetails.email.toLowerCase().trim() : undefined,
        firstName: nameParts[0] || 'Vendor',
        lastName: nameParts.slice(1).join(' ') || 'User',
        phone: contactDetails?.phone || '',
        role: USER_ROLES.VENDOR,
        userType: 'vendor',
        vendorId: vendor._id,
        vendorClientId: ownerClientId,
        isActive: true,
      });
      await user.save();
    } catch (userErr) {
      console.error('[BYV] Failed to create user record (non-fatal):', userErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Vendor onboarded successfully. Set credentials from Vendor Configurations.',
      data: {
        vendor: { id: vendor._id, vendorCode: vendor.vendorCode, companyName: vendor.companyName },
        username,
        credentialsPending: true,
      }
    });
  } catch (error) {
    console.error('[BYV] Error onboarding vendor:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

// Set vendor password (BYV central admin) — locked for 90 days
exports.setVendorPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });

    const user = await User.findOne({ vendorId: req.params.id, vendorClientId: req.byvCustomerId, userType: 'vendor' });
    if (!user) return res.status(404).json({ success: false, error: 'Vendor user account not found' });

    if (user.passwordSetAt) {
      const daysSinceSet = (Date.now() - user.passwordSetAt.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceSet < 90) {
        const daysLeft = Math.ceil(90 - daysSinceSet);
        return res.status(400).json({ success: false, error: `Password cannot be changed for ${daysLeft} more day(s).` });
      }
    }

    user.password = password;
    user.passwordSetAt = new Date();
    user.passwordSetBy = req.user._id;
    user.isActive = true; // ensure account is active when password is set
    await user.save();

    res.json({ success: true, message: 'Vendor password set successfully', data: { username: user.username } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get vendor credentials info (BYV central admin)
exports.getVendorCredentials = async (req, res) => {
  try {
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });

    const user = await User.findOne({ vendorId: req.params.id, vendorClientId: req.byvCustomerId, userType: 'vendor' }).select('username passwordSetAt');
    if (!user) return res.status(404).json({ success: false, error: 'Vendor user account not found' });

    const passwordPending = !user.passwordSetAt;
    let canChangePassword = true;
    let daysUntilChangeable = 0;
    if (user.passwordSetAt) {
      const daysSinceSet = (Date.now() - user.passwordSetAt.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceSet < 90) {
        canChangePassword = false;
        daysUntilChangeable = Math.ceil(90 - daysSinceSet);
      }
    }

    res.json({
      success: true,
      data: { username: user.username, passwordPending, canChangePassword, daysUntilChangeable, passwordSetAt: user.passwordSetAt }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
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

// ── Vendor Onboarding Request Approval (BYV Central Admin) ──

// List pending vendor onboarding requests targeted at this client's central admin
exports.getOnboardingRequests = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const filter = {
      ownerClientId: req.byvCustomerId,
      targetApprover: 'client_central_admin',
    };
    if (status) filter.status = status;
    else filter.status = { $in: ['pending', 'under_review'] };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [requests, total] = await Promise.all([
      VendorRequest.find(filter)
        .select('requestCode companyInfo.companyName contactDetails.email contactDetails.phone categories status submittedAt')
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      VendorRequest.countDocuments(filter),
    ]);

    const data = requests.map(r => ({
      _id: r._id,
      requestCode: r.requestCode,
      companyName: r.companyInfo?.companyName,
      email: r.contactDetails?.email,
      phone: r.contactDetails?.phone,
      categoriesCount: r.categories?.length || 0,
      status: r.status,
      submittedAt: r.submittedAt,
    }));

    res.json({ success: true, data, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get single onboarding request detail
exports.getOnboardingRequest = async (req, res) => {
  try {
    const request = await VendorRequest.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId, targetApprover: 'client_central_admin' })
      .populate('categories.categoryId', 'name');
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    res.json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Central admin approves a vendor onboarding request — creates vendor as client-owned
exports.approveOnboardingRequest = async (req, res) => {
  try {
    const request = await VendorRequest.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId, targetApprover: 'client_central_admin' });
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    if (request.status === 'approved') return res.status(400).json({ success: false, error: 'Request already approved' });

    // Check for duplicate email user under this client
    const existingUser = await User.findOne({ email: request.contactDetails.email, vendorClientId: req.byvCustomerId });
    if (existingUser) return res.status(409).json({ success: false, error: `A portal user with email ${request.contactDetails.email} already exists for this client` });

    // Create vendor as client-owned (read-only on admin dashboard)
    const vendor = await Vendor.create({
      companyName: request.companyInfo.companyName,
      gstin: request.companyInfo.gstNumber || undefined,
      pan: request.companyInfo.panNumber || undefined,
      contactPerson: { name: request.contactDetails.primaryContact, email: request.contactDetails.email, phone: request.contactDetails.phone, designation: request.contactDetails.designation || '' },
      address: { addressLine1: request.warehouseAddress.street, city: request.warehouseAddress.city, state: request.warehouseAddress.state, pincode: request.warehouseAddress.pincode, country: request.warehouseAddress.country || 'India' },
      warehouseAddress: { addressLine1: request.warehouseAddress.street, city: request.warehouseAddress.city, state: request.warehouseAddress.state, pincode: request.warehouseAddress.pincode, country: request.warehouseAddress.country || 'India' },
      categories: request.categories.map(c => c.categoryId).filter(Boolean),
      leadTimeDays: request.categories[0]?.leadTimeDays || 7,
      portalAccess: true,
      isActive: true,
      status: 'approved',
      ownerType: 'client',
      ownerClientId: req.byvCustomerId,
    });

    // Generate username and create user
    const client = await Customer.findById(req.byvCustomerId).select('companyName');
    const prefix = (client?.companyName || 'vendor').split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    let count = await User.countDocuments({ vendorClientId: req.byvCustomerId, userType: 'vendor' });
    let username = `${prefix}-ven${String(count + 1).padStart(4, '0')}`;
    while (await User.exists({ username })) { count++; username = `${prefix}-ven${String(count + 1).padStart(4, '0')}`; }

    const tempPassword = generateSecurePassword(10);
    const nameParts = request.contactDetails.primaryContact.split(' ');
    await new User({
      username,
      email: request.contactDetails.email,
      password: tempPassword,
      firstName: nameParts[0] || 'Vendor',
      lastName: nameParts.slice(1).join(' ') || 'User',
      phone: request.contactDetails.phone,
      role: USER_ROLES.VENDOR,
      userType: 'vendor',
      vendorId: vendor._id,
      vendorClientId: req.byvCustomerId,
      isActive: true,
    }).save();

    request.status = 'approved';
    request.vendorId = vendor._id;
    request.reviewedAt = new Date();
    request.reviewedBy = req.user._id;
    await request.save();

    // Send credentials email
    const portalUrl = process.env.VENDOR_PORTAL_URL || 'https://vendor.tradenxt.com';
    try {
      await sendEmail(
        request.contactDetails.email,
        `Your Vendor Portal Access — ${request.companyInfo.companyName}`,
        `<h2>Welcome to TradeNXT Vendor Portal!</h2>
        <p>Dear ${request.contactDetails.primaryContact},</p>
        <p>Your vendor onboarding request has been <strong>approved</strong> by ${client?.companyName || 'your client'}!</p>
        <p><strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
        <p><strong>Email:</strong> ${request.contactDetails.email}</p>
        <p><strong>Temporary Password:</strong> ${tempPassword}</p>
        <p><strong>Vendor Code:</strong> ${vendor.vendorCode}</p>
        <p>Please log in and change your password on first login.</p>
        <p>Best regards,<br/>TradeNXT Team</p>`
      );
    } catch (e) { console.error('Approval email failed:', e.message); }

    res.json({ success: true, message: 'Vendor approved and credentials sent', vendor: { id: vendor._id, vendorCode: vendor.vendorCode } });
  } catch (error) {
    console.error('[BYV] approveOnboardingRequest error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Central admin rejects a vendor onboarding request
exports.rejectOnboardingRequest = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason?.trim()) return res.status(400).json({ success: false, error: 'Rejection reason is required' });

    const request = await VendorRequest.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId, targetApprover: 'client_central_admin' });
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });

    request.status = 'rejected';
    request.rejectionReason = reason;
    request.reviewedAt = new Date();
    request.reviewedBy = req.user._id;
    await request.save();

    try {
      await sendEmail(
        request.contactDetails.email,
        `Update on your Vendor Onboarding Request — ${request.requestCode}`,
        `<p>Dear ${request.contactDetails.primaryContact},</p>
        <p>Unfortunately, your onboarding request <strong>${request.requestCode}</strong> was not approved.</p>
        <p><strong>Reason:</strong> ${reason}</p>
        <p>You may reapply after 30 days.</p>
        <p>Best regards,<br/>TradeNXT Team</p>`
      );
    } catch (e) { console.error('Rejection email failed:', e.message); }

    res.json({ success: true, message: 'Request rejected and vendor notified' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
