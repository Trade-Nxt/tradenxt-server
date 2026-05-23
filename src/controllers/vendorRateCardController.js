const VendorRateCard = require('../models/VendorRateCard');
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');
const Customer = require('../models/Customer');

const populate = (q) => q
  .populate('vendorId', 'companyName vendorCode')
  .populate('customerId', 'companyName customerCode settings')
  .populate('productId', 'name sku images')
  .populate('createdBy', 'firstName lastName')
  .populate('approvedBy', 'firstName lastName');

const findSorted = (filter) =>
  populate(VendorRateCard.find(filter).sort({ validFrom: -1 }));

// ── Vendor: create rate card (goes to pending_approval) ──────────
exports.vendorCreate = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'No vendor associated with this account' });

    const { customerId, productId } = req.body;
    if (!customerId) return res.status(400).json({ success: false, error: 'customerId is required' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    const customer = await Customer.findById(customerId);
    if (!customer) return res.status(404).json({ success: false, error: 'Client not found' });

    const rateCard = new VendorRateCard({
      ...req.body,
      vendorId,
      approvalStatus: 'pending_approval',
      createdBy: req.user._id
    });
    await rateCard.save();

    const populated = await populate(VendorRateCard.findById(rateCard._id));
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Vendor: get my rate cards (all statuses) ─────────────────────
exports.getMyRateCards = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'No vendor associated with this account' });

    const { page = 1, limit = 15, customerId, approvalStatus, excludeStatus } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const filter = { vendorId };
    if (customerId) filter.customerId = customerId;
    if (approvalStatus) filter.approvalStatus = approvalStatus;
    else if (excludeStatus) filter.approvalStatus = { $ne: excludeStatus };

    const [rateCards, total] = await Promise.all([
      findSorted(filter).skip(skip).limit(parseInt(limit)),
      VendorRateCard.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: rateCards,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Super admin: create rate card (goes active immediately) ──────
exports.create = async (req, res) => {
  try {
    const { vendorId, customerId, productId } = req.body;

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    if (!customerId) return res.status(400).json({ success: false, error: 'customerId is required' });

    const rateCard = new VendorRateCard({
      ...req.body,
      approvalStatus: 'active',
      approvedBy: req.user._id !== 'admin' ? req.user._id : undefined,
      approvedAt: new Date(),
      ...(req.user._id !== 'admin' && { createdBy: req.user._id })
    });
    await rateCard.save();

    const populated = await populate(VendorRateCard.findById(rateCard._id));
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Approve a rate card ──────────────────────────────────────────
exports.approve = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findById(req.params.id).populate('customerId', 'settings');
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });

    const isByv = rateCard.customerId?.settings?.byvEnabled === true;
    if (isByv && req.user.userType !== 'central_admin') {
      return res.status(403).json({ success: false, error: 'BYV rate cards can only be approved by the client\'s central admin.' });
    }
    if (!isByv && req.user.userType === 'central_admin') {
      return res.status(403).json({ success: false, error: 'Only the admin can approve non-BYV rate cards.' });
    }

    rateCard.approvalStatus = 'active';
    rateCard.approvedBy = req.user._id;
    rateCard.approvedAt = new Date();
    rateCard.approvalNote = req.body.note || '';
    await rateCard.save();

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Reject a rate card ───────────────────────────────────────────
exports.reject = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findById(req.params.id).populate('customerId', 'settings');
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });

    const isByv = rateCard.customerId?.settings?.byvEnabled === true;
    if (isByv && req.user.userType !== 'central_admin') {
      return res.status(403).json({ success: false, error: 'BYV rate cards can only be rejected by the client\'s central admin.' });
    }
    if (!isByv && req.user.userType === 'central_admin') {
      return res.status(403).json({ success: false, error: 'Only the admin can reject non-BYV rate cards.' });
    }

    rateCard.approvalStatus = 'rejected';
    rateCard.approvedBy = req.user._id;
    rateCard.approvedAt = new Date();
    rateCard.approvalNote = req.body.note || '';
    await rateCard.save();

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Get pending approvals (for central admin BYV or super admin) ─
exports.getPendingApprovals = async (req, res) => {
  try {
    const { page = 1, limit = 15, customerId } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const filter = { approvalStatus: 'pending_approval' };
    if (req.user.userType === 'central_admin') {
      const cid = req.user.customerId?._id || req.user.customerId;
      filter.customerId = cid;
    } else if (customerId) {
      filter.customerId = customerId;
    }

    const [rateCards, total] = await Promise.all([
      findSorted(filter).skip(skip).limit(parseInt(limit)),
      VendorRateCard.countDocuments(filter)
    ]);

    const data = rateCards.map(rc => {
      const obj = rc.toObject();
      obj.isByv = obj.customerId?.settings?.byvEnabled === true;
      return obj;
    });

    res.json({
      success: true,
      data,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Bulk create ──────────────────────────────────────────────────
exports.bulkCreate = async (req, res) => {
  try {
    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0)
      return res.status(400).json({ success: false, error: 'entries array is required' });

    const results = { created: 0, skipped: 0, errors: [] };
    for (const entry of entries) {
      try {
        const rateCard = new VendorRateCard({ ...entry, approvalStatus: 'active', ...(req.user._id !== 'admin' && { createdBy: req.user._id }) });
        await rateCard.save();
        results.created++;
      } catch (err) {
        results.errors.push(`Error: ${entry.productId} - ${err.message}`);
      }
    }
    res.status(201).json({ success: true, data: results });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Get all (super admin) ────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const { vendorId, customerId, productId, approvalStatus, excludeStatus, expired, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (vendorId) filter.vendorId = vendorId;
    if (customerId) filter.customerId = customerId;
    if (productId) filter.productId = productId;
    if (approvalStatus) filter.approvalStatus = approvalStatus;
    else if (excludeStatus) filter.approvalStatus = { $ne: excludeStatus };

    const now = new Date();
    if (expired === 'true') filter.validTo = { $lt: now };
    else if (expired === 'false') { filter.validTo = { $gte: now }; filter.validFrom = { $lte: now }; }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [rateCards, total] = await Promise.all([
      findSorted(filter).skip(skip).limit(parseInt(limit)),
      VendorRateCard.countDocuments(filter)
    ]);

    res.json({ success: true, data: rateCards, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Get single ───────────────────────────────────────────────────
exports.getById = async (req, res) => {
  try {
    const rateCard = await populate(VendorRateCard.findById(req.params.id));
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Update ───────────────────────────────────────────────────────
exports.update = async (req, res) => {
  try {
    const { vendorId, customerId, productId, createdBy, approvedBy, approvedAt, ...updateData } = req.body;
    const rateCard = await populate(VendorRateCard.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true }));
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Vendor update (resets to pending_approval) ───────────────────
exports.vendorUpdate = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { vendorId: _v, customerId: _c, productId: _p, createdBy: _cb, approvedBy: _ab, approvedAt: _aa, approvalStatus: _as, ...updateData } = req.body;

    const rateCard = await VendorRateCard.findOne({ _id: req.params.id, vendorId });
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });

    Object.assign(rateCard, updateData);
    rateCard.approvalStatus = 'pending_approval';
    rateCard.approvedBy = undefined;
    rateCard.approvedAt = undefined;
    rateCard.approvalNote = '';
    await rateCard.save();

    const populated = await populate(VendorRateCard.findById(rateCard._id));
    res.json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Deactivate ───────────────────────────────────────────────────
exports.deactivate = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findByIdAndUpdate(req.params.id, { approvalStatus: 'inactive' }, { new: true });
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, message: 'Rate card deactivated', data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Delete ───────────────────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findByIdAndDelete(req.params.id);
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, message: 'Rate card deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Vendor delete ────────────────────────────────────────────────
exports.vendorRemove = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const rateCard = await VendorRateCard.findOneAndDelete({ _id: req.params.id, vendorId });
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, message: 'Rate card deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Price lookup ─────────────────────────────────────────────────
exports.priceLookup = async (req, res) => {
  try {
    const { vendorId, customerId, productId, city, quantity } = req.query;
    if (!vendorId || !productId) return res.status(400).json({ success: false, error: 'vendorId and productId are required' });

    const rateCard = await VendorRateCard.getActiveRateCard(vendorId, customerId, productId);
    if (!rateCard) return res.status(404).json({ success: false, error: 'No active rate card found' });

    const effectivePrice = rateCard.getEffectivePrice(city, parseInt(quantity) || 1);
    const gstAmount = effectivePrice * (rateCard.gstRate / 100);
    res.json({ success: true, data: { vendorId, customerId, productId, basePrice: rateCard.basePrice, effectivePrice, gstRate: rateCard.gstRate, gstAmount, totalPrice: effectivePrice + gstAmount, hsnCode: rateCard.hsnCode, unit: rateCard.unit, moq: rateCard.moq, leadTimeDays: rateCard.leadTimeDays, validFrom: rateCard.validFrom, validTo: rateCard.validTo } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Stats ────────────────────────────────────────────────────────
exports.getStats = async (req, res) => {
  try {
    const now = new Date();
    const [total, active, pending, rejected, expired, vendorCount] = await Promise.all([
      VendorRateCard.countDocuments(),
      VendorRateCard.countDocuments({ approvalStatus: 'active', validFrom: { $lte: now }, validTo: { $gte: now } }),
      VendorRateCard.countDocuments({ approvalStatus: 'pending_approval' }),
      VendorRateCard.countDocuments({ approvalStatus: 'rejected' }),
      VendorRateCard.countDocuments({ approvalStatus: 'active', validTo: { $lt: now } }),
      VendorRateCard.distinct('vendorId', { approvalStatus: 'active' }).then(ids => ids.length)
    ]);
    res.json({ success: true, data: { total, active, pending, rejected, expired, vendorsWithRateCards: vendorCount } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
