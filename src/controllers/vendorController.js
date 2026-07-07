const Vendor = require('../models/Vendor');
const User = require('../models/User');
const Customer = require('../models/Customer');
const VendorMapping = require('../models/VendorMapping');
const { uploadToS3 } = require('../services/s3Storage');
const { USER_ROLES } = require('../config/constants');
const { createDefaultVendorMapping } = require('../services/vendorMappingService');

// Generate client-scoped vendor username: clientFirstName-Ven000N
const generateVendorUsername = async (clientId) => {
  const client = await Customer.findById(clientId).select('companyName');
  const prefix = (client?.companyName || 'vendor').split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const count = await User.countDocuments({ vendorClientId: clientId, userType: 'vendor' });
  return `${prefix}-Ven000${count + 1}`;
};

// Create new vendor (onboarding) — no password created here
exports.createVendor = async (req, res) => {
  try {
    const { companyName, gstNumber, panNumber, contactDetails, bankDetails, addresses, settings, ownerType, ownerClientId } = req.body;

    // Determine ownerType based on client's BYV status
    let resolvedOwnerType = 'tradenxt';
    if (ownerClientId) {
      const client = await Customer.findById(ownerClientId).select('settings.byvEnabled');
      resolvedOwnerType = client?.settings?.byvEnabled ? 'client' : 'tradenxt';
    }

    // Duplicate check: same email + same client = reject
    if (contactDetails?.email && ownerClientId) {
      const existingVendor = await Vendor.findOne({
        'contactPerson.email': contactDetails.email.toLowerCase().trim(),
        ownerClientId,
      });
      if (existingVendor) {
        return res.status(409).json({ success: false, error: `A vendor with email ${contactDetails.email} already exists for this client (${existingVendor.companyName} - ${existingVendor.vendorCode})` });
      }
    }

    const vendorPayload = {
      companyName,
      brandName: req.body.brandName || null,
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
        branch: bankDetails?.branch || '',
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
      categories: [],
      paymentTerms: settings?.paymentTerms || 'net_30',
      creditDays: settings?.creditDays || 30,
      preferredDeliveryDays: settings?.preferredDeliveryDays || ['Mon','Tue','Wed','Thu','Fri'],
      isActive: settings?.isActive !== false,
      status: settings?.isActive !== false ? 'active' : 'created',
      portalAccess: settings?.portalAccess || false,
      leadTimeDays: 7,
      ownerType: resolvedOwnerType,
      ownerClientId: ownerClientId || null,
    };

    const vendor = new Vendor(vendorPayload);
    await vendor.save();

    // Auto-create VendorMapping with all categories + all India
    try {
      await createDefaultVendorMapping(vendor._id, vendorPayload.leadTimeDays || 7);
    } catch (mappingErr) {
      console.error('[VendorMapping] Failed to create (non-fatal):', mappingErr.message);
    }

    // Auto-create InvoiceSetting if payment terms are decided
    if (ownerClientId && settings?.paymentTerms && settings.paymentTerms !== 'not_decided') {
      try {
        const InvoiceSetting = require('../models/InvoiceSetting');
        const termsMap = { advance: 'Immediate', immediate: 'Immediate', net_15: 'Net 15', net_30: 'Net 30', net_45: 'Net 45', net_60: 'Net 60' };
        const mappedTerms = termsMap[settings.paymentTerms] || 'Net 30';
        await InvoiceSetting.findOneAndUpdate(
          { customerId: ownerClientId, vendorId: vendor._id },
          { customerId: ownerClientId, vendorId: vendor._id, paymentTerms: mappedTerms, isActive: true },
          { upsert: true, new: true }
        );
      } catch (invoiceSettingErr) {
        console.error('[InvoiceSetting] Failed to create (non-fatal):', invoiceSettingErr.message);
      }
    }

    // Create vendor User record (no password yet — pending credential setup)
    let username = null;
    try {
      const resolvedClientId = ownerClientId || null;
      if (resolvedClientId) {
        username = await generateVendorUsername(resolvedClientId);
      } else {
        let count = await User.countDocuments({ vendorClientId: null, userType: 'vendor' });
        let candidate = `tradenxt-ven${String(count + 1).padStart(4, '0')}`;
        while (await User.exists({ username: candidate })) {
          count++;
          candidate = `tradenxt-ven${String(count + 1).padStart(4, '0')}`;
        }
        username = candidate;
      }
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
        vendorClientId: resolvedClientId,
        isActive: true,
      });
      await user.save();
    } catch (userErr) {
      console.error('[Vendor] Failed to create user record (non-fatal):', userErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Vendor created successfully. Set credentials from Vendor Configurations.',
      data: {
        vendor: { id: vendor._id, vendorCode: vendor.vendorCode, companyName: vendor.companyName },
        username,
        credentialsPending: true,
      }
    });
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(400).json({ success: false, error: error.message });
  }
};

// Set vendor password (super admin only) — locked for 90 days after setting
// Works for both super-admin-created vendors (vendorClientId: null) and BYV vendors
exports.setVendorPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }

    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    // Find the vendor user regardless of vendorClientId — super admin manages all
    const user = await User.findOne({ vendorId: req.params.id, userType: 'vendor' });
    if (!user) return res.status(404).json({ success: false, error: 'Vendor user account not found' });

    // Enforce 90-day lock
    if (user.passwordSetAt) {
      const daysSinceSet = (Date.now() - user.passwordSetAt.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceSet < 90) {
        const daysLeft = Math.ceil(90 - daysSinceSet);
        return res.status(400).json({ success: false, error: `Password cannot be changed for ${daysLeft} more day(s). It was last set ${Math.floor(daysSinceSet)} day(s) ago.` });
      }
    }

    user.password = password;
    user.passwordSetAt = new Date();
    user.passwordSetBy = req.user._id === 'admin' ? null : req.user._id;
    user.isActive = true; // ensure account is active when password is set
    await user.save();

    res.json({ success: true, message: 'Vendor password set successfully', data: { username: user.username } });
  } catch (error) {
    console.error('Error setting vendor password:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get vendor credentials info — works for both super-admin and BYV vendors
exports.getVendorCredentials = async (req, res) => {
  try {
    const user = await User.findOne({ vendorId: req.params.id, userType: 'vendor' }).select('username passwordSetAt passwordSetBy vendorClientId isActive loginAttempts lockUntil');
    if (!user) {
      // User record missing — possibly failed during vendor creation
      // Return a response that allows the admin to trigger user creation
      return res.status(404).json({ success: false, error: 'Vendor user account not found', canRetryUserCreation: true });
    }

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
      data: {
        username: user.username,
        passwordPending,
        canChangePassword,
        daysUntilChangeable,
        passwordSetAt: user.passwordSetAt,
        isActive: user.isActive,
        isLocked: !!(user.lockUntil && user.lockUntil > new Date()),
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Retry creating user record for a vendor that has no user
exports.retryCreateVendorUser = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    const existingUser = await User.findOne({ vendorId: req.params.id, userType: 'vendor' });
    if (existingUser) return res.status(409).json({ success: false, error: 'User account already exists', data: { username: existingUser.username } });

    const clientId = vendor.ownerClientId || null;
    let username;
    if (clientId) {
      username = await generateVendorUsername(clientId);
    } else {
      let count = await User.countDocuments({ vendorClientId: null, userType: 'vendor' });
      let candidate = `tradenxt-ven${String(count + 1).padStart(4, '0')}`;
      while (await User.exists({ username: candidate })) {
        count++;
        candidate = `tradenxt-ven${String(count + 1).padStart(4, '0')}`;
      }
      username = candidate;
    }

    const email = vendor.contactPerson?.email || undefined;
    const nameParts = (vendor.contactPerson?.name || 'Vendor User').split(' ');
    const user = new User({
      username,
      email,
      firstName: nameParts[0] || 'Vendor',
      lastName: nameParts.slice(1).join(' ') || 'User',
      phone: vendor.contactPerson?.phone || '',
      role: USER_ROLES.VENDOR,
      userType: 'vendor',
      vendorId: vendor._id,
      vendorClientId: clientId,
      isActive: true,
    });
    await user.save();

    res.json({ success: true, message: 'Vendor user account created', data: { username } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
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
      .populate('ownerClientId', 'companyName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Vendor.countDocuments(filter);

    // Attach vendor usernames and profile images
    const vendorIds = vendors.map(v => v._id);
    const vendorUsers = await User.find({ vendorId: { $in: vendorIds }, userType: 'vendor' }).select('vendorId username profileImage').lean();
    const usernameMap = {};
    const profileImageMap = {};
    vendorUsers.forEach(u => { usernameMap[u.vendorId.toString()] = u.username; profileImageMap[u.vendorId.toString()] = u.profileImage || null; });
    const vendorsWithUsername = vendors.map(v => {
      const obj = v.toObject();
      obj.username = usernameMap[v._id.toString()] || null;
      obj.profileImage = profileImageMap[v._id.toString()] || null;
      return obj;
    });

    res.json({
      success: true,
      data: vendorsWithUsername,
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
        branch: bankDetails.branch || '',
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

    // Auto-create/update InvoiceSetting if payment terms changed to a decided value
    if (settings?.paymentTerms && settings.paymentTerms !== 'not_decided' && vendor.ownerClientId) {
      try {
        const InvoiceSetting = require('../models/InvoiceSetting');
        const termsMap = { advance: 'Immediate', immediate: 'Immediate', net_15: 'Net 15', net_30: 'Net 30', net_45: 'Net 45', net_60: 'Net 60' };
        const mappedTerms = termsMap[settings.paymentTerms] || 'Net 30';
        await InvoiceSetting.findOneAndUpdate(
          { customerId: vendor.ownerClientId, vendorId: vendor._id },
          { customerId: vendor.ownerClientId, vendorId: vendor._id, paymentTerms: mappedTerms, isActive: true },
          { upsert: true, new: true }
        );
      } catch (e) { console.error('[InvoiceSetting] update failed (non-fatal):', e.message); }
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
    
    if (!['gst_certificate', 'pan_card', 'cancelled_cheque', 'agreement', 'fssai', 'iso', 'trade_license', 'msme', 'import_export_code', 'other_certification', 'other'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid document type'
      });
    }
    
    const uploadResult = await uploadToS3(req.file, 'vendor-documents');
    const fileUrl = uploadResult.url;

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
      filePath: fileUrl,
      url: fileUrl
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

// Unlock vendor account (reset login attempts and lock)
exports.unlockVendorAccount = async (req, res) => {
  try {
    const user = await User.findOne({ vendorId: req.params.id, userType: 'vendor' });
    if (!user) return res.status(404).json({ success: false, error: 'Vendor user account not found' });

    user.loginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    res.json({ success: true, message: 'Vendor account unlocked successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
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

// ─── Vendor Scoreboard (Priority Page) ────────────────────────────────────────
exports.getVendorScoreboard = async (req, res) => {
  try {
    const VendorOrder = require('../models/VendorOrder');
    const VendorMapping = require('../models/VendorMapping');

    const vendors = await Vendor.find({ isActive: true })
      .select('vendorCode companyName status performance leadTimeDays address ownerType ownerClientId')
      .populate('ownerClientId', 'companyName')
      .lean();

    // Fetch profile images for all vendors
    const scoreboardVendorIds = vendors.map(v => v._id);
    const scoreboardUsers = await User.find({ vendorId: { $in: scoreboardVendorIds }, userType: 'vendor' }).select('vendorId profileImage').lean();
    const scoreboardImageMap = {};
    scoreboardUsers.forEach(u => { scoreboardImageMap[u.vendorId.toString()] = u.profileImage || null; });

    const results = [];

    for (const vendor of vendors) {
      // Get order stats
      const orders = await VendorOrder.find({ vendorId: vendor._id }).select('vendorStatus slaStatus').lean();
      const totalOrders = orders.length;
      const completedOrders = orders.filter(o => o.vendorStatus === 'delivered').length;
      const cancelledOrders = orders.filter(o => o.vendorStatus === 'cancelled').length;
      const onTimeDeliveries = orders.filter(o => o.vendorStatus === 'delivered' && o.slaStatus === 'on_time').length;
      const onTimeRate = completedOrders > 0 ? Math.round((onTimeDeliveries / completedOrders) * 100 * 10) / 10 : 0;

      // Get mapping for lead time
      const mapping = await VendorMapping.findOne({ vendorId: vendor._id, isActive: true }).select('leadTimeDays').lean();
      const leadTimeDays = mapping?.leadTimeDays || vendor.leadTimeDays || 7;

      // Calculate scores (same formula as comparison service — no-pricing mode)
      let leadTimeScore;
      if (leadTimeDays <= 1) leadTimeScore = 100;
      else if (leadTimeDays <= 3) leadTimeScore = 90;
      else if (leadTimeDays <= 5) leadTimeScore = 75;
      else if (leadTimeDays <= 7) leadTimeScore = 60;
      else if (leadTimeDays <= 10) leadTimeScore = 40;
      else if (leadTimeDays <= 14) leadTimeScore = 20;
      else leadTimeScore = 10;

      const ratingScore = ((vendor.performance?.averageRating || 0) / 5) * 100;
      const slaScore = vendor.performance?.slaComplianceRate || 0;

      // Freshly onboarded vendors with no orders start at score 50
      const totalScore = totalOrders === 0 ? 50 : Math.round((
        leadTimeScore * 0.30 +
        onTimeRate * 0.30 +
        ratingScore * 0.20 +
        slaScore * 0.20
      ) * 10) / 10;

      results.push({
        _id: vendor._id,
        vendorCode: vendor.vendorCode,
        companyName: vendor.companyName,
        profileImage: scoreboardImageMap[vendor._id.toString()] || null,
        status: vendor.status,
        city: vendor.address?.city || '',
        state: vendor.address?.state || '',
        client: vendor.ownerClientId?.companyName || 'TradeNXT',
        leadTimeDays,
        totalOrders,
        completedOrders,
        cancelledOrders,
        onTimeRate,
        averageRating: vendor.performance?.averageRating || 0,
        slaComplianceRate: slaScore,
        scores: {
          leadTime: Math.round(leadTimeScore * 10) / 10,
          onTimeDelivery: Math.round(onTimeRate * 10) / 10,
          rating: Math.round(ratingScore * 10) / 10,
          sla: Math.round(slaScore * 10) / 10,
          total: totalScore
        }
      });
    }

    results.sort((a, b) => b.scores.total - a.scores.total);

    res.json({ success: true, data: results });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
