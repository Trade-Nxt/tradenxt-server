const SavedAddress = require('../models/SavedAddress');

// GET /api/v1/branches/:branchId/saved-addresses
const getSavedAddresses = async (req, res) => {
  try {
    const { branchId } = req.params;
    const userRole   = req.user.userType || req.user.role;

    // branch_admin can only access their own branch
    if (userRole === 'branch_admin') {
      const userBranchId = (req.user.branchId?._id || req.user.branchId)?.toString();
      if (userBranchId && userBranchId !== branchId) {
        return res.status(403).json({ error: 'Access denied to this branch.' });
      }
    }

    const addresses = await SavedAddress.find({ branchId, isActive: true })
      .sort({ usageCount: -1, lastUsedAt: -1 });

    res.json({ success: true, data: addresses });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/v1/branches/:branchId/saved-addresses
const createSavedAddress = async (req, res) => {
  try {
    const { branchId } = req.params;
    const { addressLine1, addressLine2, city, state, pincode, country, label } = req.body;

    if (!addressLine1?.trim() || !city?.trim() || !state?.trim() || !pincode) {
      return res.status(400).json({ error: 'addressLine1, city, state and pincode are required' });
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      return res.status(400).json({ error: 'Invalid 6-digit pincode' });
    }

    // Duplicate checks
    const existing = await SavedAddress.findOne({
      branchId,
      addressLine1: { $regex: new RegExp(`^${addressLine1.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      pincode,
      isActive: true
    });

    if (existing) {
      existing.usageCount += 1;
      existing.lastUsedAt = new Date();
      await existing.save();
      return res.json({
        success: true,
        data: existing,
        message: 'Address already exists — usage count updated'
      });
    }

    const newAddress = await SavedAddress.create({
      branchId,
      addressLine1: addressLine1.trim(),
      addressLine2: addressLine2?.trim() || '',
      city:         city.trim(),
      state:        state.trim(),
      pincode,
      country:      country || 'India',
      label:        label?.trim() || `${city.trim()} Address`,
      createdBy:    req.user._id,
      usageCount:   1,
      lastUsedAt:   new Date()
    });

    res.status(201).json({ success: true, data: newAddress });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// PATCH /api/v1/branches/:branchId/saved-addresses/:addressId
const updateSavedAddress = async (req, res) => {
  try {
    const { branchId, addressId } = req.params;
    const { label, addressLine1, addressLine2, city, state, pincode, country } = req.body;

    const address = await SavedAddress.findOne({ _id: addressId, branchId, isActive: true });
    if (!address) return res.status(404).json({ error: 'Saved address not found' });

    if (label        !== undefined) address.label        = label;
    if (addressLine1 !== undefined) address.addressLine1 = addressLine1;
    if (addressLine2 !== undefined) address.addressLine2 = addressLine2;
    if (city         !== undefined) address.city         = city;
    if (state        !== undefined) address.state        = state;
    if (pincode      !== undefined) address.pincode      = pincode;
    if (country      !== undefined) address.country      = country;

    await address.save();
    res.json({ success: true, data: address });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// DELETE /api/v1/branches/:branchId/saved-addresses/:addressId
const deleteSavedAddress = async (req, res) => {
  try {
    const { branchId, addressId } = req.params;

    const address = await SavedAddress.findOne({ _id: addressId, branchId });
    if (!address) return res.status(404).json({ error: 'Saved address not found' });

    address.isActive = false;
    await address.save();

    res.json({ success: true, message: 'Address removed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Internal helper — used by orderController, not exposed as a route
const incrementAddressUsage = async (branchId, addressLine1, pincode) => {
  await SavedAddress.findOneAndUpdate(
    {
      branchId,
      addressLine1: { $regex: new RegExp(`^${addressLine1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      pincode,
      isActive: true
    },
    { $inc: { usageCount: 1 }, $set: { lastUsedAt: new Date() } }
  );
};

module.exports = {
  getSavedAddresses,
  createSavedAddress,
  updateSavedAddress,
  deleteSavedAddress,
  incrementAddressUsage
};
