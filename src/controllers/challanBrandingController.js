const mongoose = require('mongoose');
const ChallanBrandingProfile = require('../models/ChallanBrandingProfile');
const { uploadToS3 } = require('../services/s3Storage');

// GET /api/v1/customers/:customerId/challan-branding-status
// Narrow endpoint: returns only { useCustomBranding } — accessible to the customer's own roles.
exports.getChallanBrandingStatus = async (req, res) => {
  try {
    const role = req.user?.role || req.user?.userType;
    // central_admin and branch_admin may only check their own customer's status
    if (role === 'central_admin' || role === 'branch_admin') {
      const rawCid = req.user.customerId;
      const userCustomerId = (rawCid?._id ?? rawCid)?.toString();
      if (!userCustomerId || userCustomerId !== req.params.customerId) {
        return res.status(403).json({ success: false, message: 'Access denied — you can only check branding status for your own account' });
      }
    }
    const profile = await ChallanBrandingProfile.findOne({ customerId: req.params.customerId }).select('useCustomBranding').lean();
    res.json({ useCustomBranding: profile?.useCustomBranding === true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/v1/customers/:customerId/challan-branding
exports.getChallanBranding = async (req, res) => {
  try {
    const profile = await ChallanBrandingProfile.findOne({ customerId: req.params.customerId }).lean();
    // Return empty defaults if not yet configured — frontend can treat null as "not set"
    res.json({ success: true, data: profile || null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/v1/customers/:customerId/challan-branding
// Accepts multipart/form-data (logo file optional) or JSON (no logo change).
// Uses upload.single('logo') middleware mounted in the route.
exports.putChallanBranding = async (req, res) => {
  try {
    const { customerId } = req.params;
    const {
      useCustomBranding, companyName, companyAddress,
      gstin, phone, email, website, termsText
    } = req.body;

    const createdBy = mongoose.isValidObjectId(req.user._id) ? req.user._id : undefined;

    const update = {
      useCustomBranding: useCustomBranding === 'true' || useCustomBranding === true,
      companyName:    companyName    ?? '',
      companyAddress: companyAddress ?? '',
      gstin:          gstin          ?? '',
      phone:          phone          ?? '',
      email:          email          ?? '',
      website:        website        ?? '',
      termsText:      termsText      ?? null,
      ...(createdBy ? { createdBy } : {}),
      updatedAt:      new Date()
    };

    // Upload new logo if a file was provided
    if (req.file) {
      const result = await uploadToS3(req.file, 'challan-branding-logos');
      update.logoUrl = result.url;
    }

    const profile = await ChallanBrandingProfile.findOneAndUpdate(
      { customerId },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
