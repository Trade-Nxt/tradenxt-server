const CityTAT = require('../models/CityTAT');
const TATRequest = require('../models/TATRequest');
const Vendor = require('../models/Vendor');

// ── Admin: get all active TAT records ────────────────────────────
exports.adminGetAllTAT = async (req, res) => {
  try {
    const query = { isActive: true };
    if (req.query.vendorId) query.vendorId = req.query.vendorId;
    if (req.query.originCity) query.originCity = req.query.originCity;
    if (req.query.destinationCity) query.destinationCity = req.query.destinationCity;

    const records = await CityTAT.find(query)
      .populate('vendorId', 'companyName')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: records });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Admin: create TAT record (goes live immediately) ─────────────
exports.adminCreateTAT = async (req, res) => {
  try {
    const { vendorId, originCity, destinationCity, tatDays } = req.body;

    const existing = await CityTAT.findOne({
      vendorId: vendorId || null,
      originCity,
      destinationCity,
      isActive: true
    });
    if (existing) {
      return res.status(409).json({ success: false, error: 'TAT already configured for this route' });
    }

    const mongoose = require('mongoose');
    const createdBy = mongoose.isValidObjectId(req.user._id) ? req.user._id : undefined;

    const record = await CityTAT.create({
      vendorId: vendorId || null,
      originCity,
      destinationCity,
      tatDays,
      source: 'admin',
      ...(createdBy ? { createdBy } : {})
    });

    const populated = await CityTAT.findById(record._id).populate('vendorId', 'companyName');
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Admin: update TAT (tatDays only) ─────────────────────────────
exports.adminUpdateTAT = async (req, res) => {
  try {
    const { tatDays } = req.body;
    const record = await CityTAT.findByIdAndUpdate(
      req.params.id,
      { tatDays, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).populate('vendorId', 'companyName');

    if (!record) return res.status(404).json({ success: false, error: 'TAT record not found' });
    res.status(200).json({ success: true, data: record });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Admin: deactivate TAT (soft delete) ──────────────────────────
exports.adminDeactivateTAT = async (req, res) => {
  try {
    const record = await CityTAT.findByIdAndUpdate(
      req.params.id,
      { isActive: false, updatedAt: new Date() },
      { new: true }
    );
    if (!record) return res.status(404).json({ success: false, error: 'TAT record not found' });
    res.status(200).json({ success: true, message: 'TAT deactivated' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Admin: get TAT requests ───────────────────────────────────────
exports.adminGetTATRequests = async (req, res) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.vendorId) query.vendorId = req.query.vendorId;

    const requests = await TATRequest.find(query)
      .populate('vendorId', 'companyName')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Admin: review (approve / reject) a TAT request ───────────────
exports.adminReviewTATRequest = async (req, res) => {
  try {
    const { action, reviewNote } = req.body;
    const request = await TATRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ success: false, error: 'TAT request not found' });

    if (action === 'approve') {
      const existing = await CityTAT.findOne({
        vendorId: request.vendorId,
        originCity: request.originCity,
        destinationCity: request.destinationCity,
        isActive: true
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'Active TAT already exists for this route. Deactivate it first.'
        });
      }

      const mongoose = require('mongoose');
      const createdBy = mongoose.isValidObjectId(req.user._id) ? req.user._id : undefined;

      const cityTAT = await CityTAT.create({
        vendorId: request.vendorId,
        originCity: request.originCity,
        destinationCity: request.destinationCity,
        tatDays: request.requestedTatDays,
        isActive: true,
        source: 'vendor_request',
        ...(createdBy ? { createdBy } : {})
      });

      request.status = 'approved';
      request.reviewedBy = req.user._id;
      request.reviewNote = reviewNote || null;
      request.linkedCityTATId = cityTAT._id;
      request.updatedAt = new Date();
      await request.save();

      return res.status(200).json({ success: true, data: request });
    }

    if (action === 'reject') {
      request.status = 'rejected';
      request.reviewedBy = req.user._id;
      request.reviewNote = reviewNote || null;
      request.updatedAt = new Date();
      await request.save();

      return res.status(200).json({ success: true, data: request });
    }

    res.status(400).json({ success: false, error: 'action must be approve or reject' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Vendor: get my TAT + platform defaults ────────────────────────
exports.vendorGetMyTAT = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;

    const [vendorSpecific, platformDefaults] = await Promise.all([
      CityTAT.find({ vendorId, isActive: true }).sort({ createdAt: -1 }),
      CityTAT.find({ vendorId: null, isActive: true }).sort({ createdAt: -1 })
    ]);

    res.status(200).json({ success: true, data: { vendorSpecific, platformDefaults } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Vendor: get my TAT requests (all statuses) ────────────────────
exports.vendorGetMyTATRequests = async (req, res) => {
  try {
    const requests = await TATRequest.find({ vendorId: req.user.vendorId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Vendor: submit a TAT request ─────────────────────────────────
exports.vendorSubmitTATRequest = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { destinationCity, requestedTatDays } = req.body;

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    const originCity = vendor.warehouseAddress?.city;
    if (!originCity) {
      return res.status(400).json({ success: false, error: 'Warehouse city not set on your profile. Please update your warehouse address first.' });
    }

    const serviceableCities = vendor.serviceableLocations?.cities || [];
    const cityMatch = serviceableCities.some(
      c => c.toLowerCase() === destinationCity.toLowerCase()
    );
    if (!cityMatch) {
      return res.status(400).json({
        success: false,
        error: 'Destination city is not in your serviceable locations. Add it to serviceable cities first.'
      });
    }

    const pendingExists = await TATRequest.findOne({
      vendorId,
      originCity,
      destinationCity,
      status: 'pending'
    });
    if (pendingExists) {
      return res.status(409).json({ success: false, error: 'A pending request already exists for this route' });
    }

    const request = await TATRequest.create({
      vendorId,
      originCity,
      destinationCity,
      requestedTatDays,
      status: 'pending'
    });

    res.status(201).json({ success: true, data: request });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};
