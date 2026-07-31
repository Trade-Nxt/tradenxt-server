const VendorRateCard = require('../models/VendorRateCard');
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');

const populate = (q) => q
  .populate('vendorId', 'companyName vendorCode')
  .populate('productId', 'name sku images pricing')
  .populate('createdBy', 'firstName lastName');

const findSorted = (filter) =>
  populate(VendorRateCard.find(filter).sort({ validFrom: -1 }));

// ── Create (admin only, goes active immediately) ─────────────────
exports.create = async (req, res) => {
  try {
    const { vendorId, productId, validFrom, validTo } = req.body;

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    // Check for overlapping active rate card for same vendor+product
    const existing = await VendorRateCard.findOne({
      vendorId, productId, status: 'active',
      validFrom: { $lte: new Date(validTo) },
      validTo: { $gte: new Date(validFrom) }
    });
    if (existing) return res.status(400).json({
      success: false,
      error: 'An active rate card already exists for this vendor + product in the given date range'
    });

    const rateCard = new VendorRateCard({
      ...req.body,
      status: 'active',
      ...(req.user._id !== 'admin' && { createdBy: req.user._id })
    });
    await rateCard.save();

    const populated = await populate(VendorRateCard.findById(rateCard._id));
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Get all (admin) ──────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const { vendorId, productId, status, expired, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (vendorId) filter.vendorId = vendorId;
    if (productId) filter.productId = productId;
    if (status) filter.status = status;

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
    const { vendorId, productId, createdBy, ...updateData } = req.body;
    const rateCard = await populate(VendorRateCard.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true }));
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Deactivate ───────────────────────────────────────────────────
exports.deactivate = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findByIdAndUpdate(req.params.id, { status: 'inactive' }, { new: true });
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

// ── Price lookup ─────────────────────────────────────────────────
exports.priceLookup = async (req, res) => {
  try {
    const { vendorId, productId } = req.query;
    if (!vendorId || !productId) return res.status(400).json({ success: false, error: 'vendorId and productId are required' });

    const rateCard = await VendorRateCard.getActiveRateCard(vendorId, productId);
    if (!rateCard) return res.status(404).json({ success: false, error: 'No active rate card found' });

    const gstAmount = rateCard.basePrice * (rateCard.gstRate / 100);
    res.json({
      success: true,
      data: {
        vendorId,
        productId,
        basePrice: rateCard.basePrice,
        gstRate: rateCard.gstRate,
        gstAmount,
        totalPrice: rateCard.basePrice + gstAmount,
        hsnCode: rateCard.hsnCode,
        unit: rateCard.unit,
        moq: rateCard.moq,
        leadTimeDays: rateCard.leadTimeDays,
        validFrom: rateCard.validFrom,
        validTo: rateCard.validTo
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Stats ────────────────────────────────────────────────────────
exports.getStats = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [total, active, inactive, expired, expiringSoon, vendorCount] = await Promise.all([
      VendorRateCard.countDocuments(),
      VendorRateCard.countDocuments({ status: 'active', validFrom: { $lte: now }, validTo: { $gte: now } }),
      VendorRateCard.countDocuments({ status: 'inactive' }),
      VendorRateCard.countDocuments({ status: 'active', validTo: { $lt: now } }),
      VendorRateCard.countDocuments({ status: 'active', validTo: { $gte: now, $lte: thirtyDaysFromNow } }),
      VendorRateCard.distinct('vendorId', { status: 'active' }).then(ids => ids.length)
    ]);

    res.json({ success: true, data: { total, active, inactive, expired, expiringSoon, vendorsWithRateCards: vendorCount } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Vendor: get my rate cards (read-only, for vendor portal) ─────
exports.getMyRateCards = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'No vendor associated with this account' });

    const { page = 1, limit = 15, status } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const filter = { vendorId };
    if (status) filter.status = status;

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
