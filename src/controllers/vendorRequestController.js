const VendorRequest = require('../models/VendorRequest');
const Vendor = require('../models/Vendor');
const User = require('../models/User');
const Customer = require('../models/Customer');
const mongoose = require('mongoose');
const { sendEmail } = require('../services/emailService');
const { generateSecurePassword } = require('../utils/generatePassword');
const { USER_ROLES } = require('../config/constants');
const { createDefaultVendorMapping } = require('../services/vendorMappingService');

// Handles hardcoded 'admin' string which is not a valid ObjectId
const toObjectId = (id) => {
  if (!id || id === 'admin') return null;
  try { return new mongoose.Types.ObjectId(String(id)); } catch { return null; }
};

// POST /api/v1/vendor-requests  (public)
exports.createRequest = async (req, res) => {
  try {
    const { companyInfo, contactDetails, warehouseAddress, categories, customCategories, additionalInfo } = req.body;

    if (!companyInfo?.companyName || !contactDetails?.email || !contactDetails?.phone ||
        !contactDetails?.primaryContact || !companyInfo?.businessType ||
        !warehouseAddress?.street || !warehouseAddress?.city ||
        !warehouseAddress?.state || !warehouseAddress?.pincode) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    // ownerClientId is null for TradeNXT-managed requests, set for BYV requests
    const { ownerClientId } = req.body;

    const existing = await VendorRequest.findOne({
      'contactDetails.email': contactDetails.email.toLowerCase().trim(),
      ownerClientId: ownerClientId || null,
      status: { $in: ['pending', 'under_review'] },
    });
    if (existing) {
      return res.status(409).json({ success: false, error: 'A request from this email is already under review' });
    }

    // Check if a vendor with same email already exists
    const existingVendor = await Vendor.findOne({
      'contactPerson.email': contactDetails.email.toLowerCase().trim(),
      ...(ownerClientId ? { ownerClientId } : { ownerType: 'tradenxt' }),
    });
    if (existingVendor) {
      return res.status(409).json({ success: false, error: `A vendor with this email already exists (${existingVendor.companyName})` });
    }

    // Determine target approver — BYV clients with byvEnabled route to client_central_admin
    let targetApprover = 'admin';
    if (ownerClientId) {
      const client = await Customer.findById(ownerClientId).select('settings.byvEnabled');
      if (client?.settings?.byvEnabled) {
        targetApprover = 'client_central_admin';
      }
    }

    const request = await VendorRequest.create({ companyInfo, contactDetails, warehouseAddress, categories: categories || [], customCategories, additionalInfo, ownerClientId: ownerClientId || null, targetApprover, brandName: req.body.brandName || null });

    try {
      await sendEmail(
        contactDetails.email,
        `Onboarding Request Received — ${request.requestCode}`,
        `<h2>Thank you for your interest in TradeNXT!</h2>
        <p>Dear ${contactDetails.primaryContact},</p>
        <p>We've received your vendor onboarding request <strong>${request.requestCode}</strong>.</p>
        <p>Our team will review your application within <strong>2–3 business days</strong> and get back to you.</p>
        <p>Best regards,<br/>TradeNXT Team</p>`
      );
    } catch (e) { console.error('Ack email failed:', e.message); }

    res.status(201).json({ success: true, requestCode: request.requestCode, message: 'Request submitted successfully' });
  } catch (error) {
    console.error('createRequest error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// GET /api/v1/vendor-requests  (admin)
exports.getRequests = async (req, res) => {
  try {
    const { status, search, page = 1, limit = 10 } = req.query;
    const filter = { targetApprover: { $ne: 'client_central_admin' } };
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { 'companyInfo.companyName': { $regex: search, $options: 'i' } },
        { 'contactDetails.email': { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [requests, total] = await Promise.all([
      VendorRequest.find(filter)
        .select('requestCode companyInfo.companyName contactDetails.email contactDetails.phone categories status submittedAt reviewedAt ownerClientId')
        .populate('ownerClientId', 'companyName')
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      VendorRequest.countDocuments(filter),
    ]);

    const counts = await VendorRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
    const statusCounts = { all: total };
    counts.forEach(c => { statusCounts[c._id] = c.count; });

    const data = requests.map(r => ({
      _id: r._id,
      requestCode: r.requestCode,
      companyName: r.companyInfo?.companyName,
      email: r.contactDetails?.email,
      phone: r.contactDetails?.phone,
      categoriesCount: r.categories?.length || 0,
      status: r.status,
      submittedAt: r.submittedAt,
      reviewedAt: r.reviewedAt,
      clientName: r.ownerClientId?.companyName || null,
    }));

    res.json({
      success: true, data, statusCounts,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// GET /api/v1/vendor-requests/:id  (admin)
exports.getRequest = async (req, res) => {
  try {
    const request = await VendorRequest.findById(req.params.id)
      .populate('categories.categoryId', 'name')
      .populate('reviewedBy', 'firstName lastName email')
      .populate('vendorId', 'vendorCode companyName')
      .populate('ownerClientId', 'companyName');
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    res.json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// PATCH /api/v1/vendor-requests/:id/status  (admin)
exports.updateStatus = async (req, res) => {
  try {
    const { status, rejectionReason, notes } = req.body;
    if (!['under_review', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid status' });
    }

    const request = await VendorRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });

    // ── UNDER REVIEW ──
    if (status === 'under_review') {
      request.status = 'under_review';
      if (notes) request.notes = notes;
      await request.save();
      return res.json({ success: true, message: 'Request marked as under review' });
    }

    // ── REJECTED ──
    if (status === 'rejected') {
      if (!rejectionReason?.trim()) {
        return res.status(400).json({ success: false, error: 'Rejection reason is required' });
      }
      request.status = 'rejected';
      request.rejectionReason = rejectionReason;
      request.reviewedAt = new Date();
      request.reviewedBy = toObjectId(req.user._id);
      if (notes) request.notes = notes;
      await request.save();

      try {
        await sendEmail(
          request.contactDetails.email,
          `Update on your Vendor Onboarding Request — ${request.requestCode}`,
          `<h2>Vendor Onboarding Request Update</h2>
          <p>Dear ${request.contactDetails.primaryContact},</p>
          <p>Unfortunately, we could not approve your onboarding request <strong>${request.requestCode}</strong> at this time.</p>
          <p><strong>Reason:</strong> ${rejectionReason}</p>
          <p>You may reapply after 30 days.</p>
          <p>Best regards,<br/>TradeNXT Team</p>`
        );
      } catch (e) { console.error('Rejection email failed:', e.message); }

      return res.json({ success: true, message: 'Request rejected and vendor notified' });
    }

    // ── APPROVED ──
    if (status === 'approved') {
      // Check for duplicate email user under the same client
      const existingUser = await User.findOne({ email: request.contactDetails.email, vendorClientId: request.ownerClientId || null });
      if (existingUser) {
        return res.status(409).json({ success: false, error: `A portal user with email ${request.contactDetails.email} already exists for this client` });
      }

      // Check for duplicate GST/PAN under same client
      if (request.companyInfo.gstNumber) {
        const gstExists = await Vendor.findOne({ gstin: request.companyInfo.gstNumber.toUpperCase(), ownerClientId: request.ownerClientId || null });
        if (gstExists) {
          return res.status(409).json({ success: false, error: `A vendor with GST number ${request.companyInfo.gstNumber} already exists for this client (${gstExists.companyName} - ${gstExists.vendorCode})` });
        }
      }
      if (request.companyInfo.panNumber) {
        const panExists = await Vendor.findOne({ pan: request.companyInfo.panNumber.toUpperCase(), ownerClientId: request.ownerClientId || null });
        if (panExists) {
          return res.status(409).json({ success: false, error: `A vendor with PAN ${request.companyInfo.panNumber} already exists for this client (${panExists.companyName} - ${panExists.vendorCode})` });
        }
      }

      const vendor = await Vendor.create({
        companyName: request.companyInfo.companyName,
        brandName: request.brandName || null,
        gstin: request.companyInfo.gstNumber || undefined,
        pan: request.companyInfo.panNumber || undefined,
        contactPerson: {
          name: request.contactDetails.primaryContact,
          email: request.contactDetails.email,
          phone: request.contactDetails.phone,
          designation: request.contactDetails.designation || '',
        },
        address: {
          addressLine1: request.warehouseAddress.street,
          city: request.warehouseAddress.city,
          state: request.warehouseAddress.state,
          pincode: request.warehouseAddress.pincode,
          country: request.warehouseAddress.country || 'India',
        },
        warehouseAddress: {
          addressLine1: request.warehouseAddress.street,
          city: request.warehouseAddress.city,
          state: request.warehouseAddress.state,
          pincode: request.warehouseAddress.pincode,
          country: request.warehouseAddress.country || 'India',
        },
        categories: request.categories.map(c => c.categoryId).filter(Boolean),
        leadTimeDays: request.categories[0]?.leadTimeDays || 7,
        portalAccess: true,
        isActive: true,
        status: 'approved',
        ownerType: request.targetApprover === 'client_central_admin' ? 'client' : 'tradenxt',
        ownerClientId: request.ownerClientId || null,
      });

      const tempPassword = generateSecurePassword(10);
      const nameParts = request.contactDetails.primaryContact.split(' ');

      // Generate username scoped to client (BYV) or tradenxt
      let username;
      let vendorClientId = null;
      if (request.ownerClientId) {
        vendorClientId = request.ownerClientId;
        const client = await Customer.findById(vendorClientId).select('companyName');
        const prefix = (client?.companyName || 'vendor').split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
        let count = await User.countDocuments({ vendorClientId, userType: 'vendor' });
        let candidate = `${prefix}-ven${String(count + 1).padStart(4, '0')}`;
        while (await User.exists({ username: candidate })) {
          count++;
          candidate = `${prefix}-ven${String(count + 1).padStart(4, '0')}`;
        }
        username = candidate;
      } else {
        let count = await User.countDocuments({ vendorClientId: null, userType: 'vendor' });
        let candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
        while (await User.exists({ username: candidate })) {
          count++;
          candidate = `tradenxt-ven-${String(count + 1).padStart(8, '0')}`;
        }
        username = candidate;
      }

      const user = new User({
        username,
        email: request.contactDetails.email,
        password: tempPassword,
        firstName: nameParts[0] || 'Vendor',
        lastName: nameParts.slice(1).join(' ') || 'User',
        phone: request.contactDetails.phone,
        role: USER_ROLES.VENDOR,
        userType: 'vendor',
        vendorId: vendor._id,
        vendorClientId,
        isActive: true,
      });
      await user.save();

      // Auto-create VendorMapping with all categories + all India
      try {
        await createDefaultVendorMapping(vendor._id, request.categories[0]?.leadTimeDays || 7);
      } catch (mappingErr) {
        console.error('[VendorRequest VendorMapping] Failed to create (non-fatal):', mappingErr.message);
      }

      request.status = 'approved';
      request.vendorId = vendor._id;
      request.reviewedAt = new Date();
      request.reviewedBy = toObjectId(req.user._id);
      if (notes) request.notes = notes;
      await request.save();

      const portalUrl = process.env.VENDOR_PORTAL_URL || 'https://vendor.tradenxt.com';
      try {
        await sendEmail(
          request.contactDetails.email,
          `Your Vendor Portal Access — ${request.companyInfo.companyName}`,
          `<h2>Welcome to TradeNXT Vendor Portal!</h2>
          <p>Dear ${request.contactDetails.primaryContact},</p>
          <p>Your vendor onboarding request has been <strong>approved</strong>!</p>
          <h3>Your Login Credentials:</h3>
          <p><strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
          <p><strong>Email:</strong> ${request.contactDetails.email}</p>
          <p><strong>Temporary Password:</strong> ${tempPassword}</p>
          <p><strong>Vendor Code:</strong> ${vendor.vendorCode}</p>
          <p>Please log in and change your password on first login.</p>
          <p>Best regards,<br/>TradeNXT Team</p>`
        );
      } catch (e) { console.error('Approval email failed:', e.message); }

      return res.json({
        success: true,
        message: 'Vendor approved and credentials sent',
        vendor: { id: vendor._id, vendorCode: vendor.vendorCode },
      });
    }
  } catch (error) {
    console.error('updateStatus error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// PATCH /api/v1/vendor-requests/:id/notes  (admin)
exports.updateNotes = async (req, res) => {
  try {
    const request = await VendorRequest.findByIdAndUpdate(
      req.params.id,
      { notes: req.body.notes },
      { new: true }
    );
    if (!request) return res.status(404).json({ success: false, error: 'Request not found' });
    res.json({ success: true, data: { notes: request.notes } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
