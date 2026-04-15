const VendorRateCard = require('../models/VendorRateCard');
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');

// Create rate card entry
exports.create = async (req, res) => {
  try {
    const { vendorId, productId, validFrom, validTo } = req.body;

    // Validate vendor exists
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    // Validate product exists
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    // Check for overlapping active rate card
    const existing = await VendorRateCard.findOne({
      vendorId,
      productId,
      isActive: true,
      $or: [
        { validFrom: { $lte: new Date(validTo) }, validTo: { $gte: new Date(validFrom) } }
      ]
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        error: 'An active rate card already exists for this vendor + product in the given date range'
      });
    }

    const rateCard = new VendorRateCard({
      ...req.body,
      ...(req.user._id !== 'admin' && { createdBy: req.user._id })
    });
    await rateCard.save();

    const populated = await VendorRateCard.findById(rateCard._id)
      .populate('vendorId', 'companyName vendorCode')
      .populate('productId', 'name sku')
      .populate('createdBy', 'firstName lastName');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Bulk create rate cards
exports.bulkCreate = async (req, res) => {
  try {
    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, error: 'entries array is required' });
    }

    const results = { created: 0, skipped: 0, errors: [] };

    for (const entry of entries) {
      try {
        const existing = await VendorRateCard.findOne({
          vendorId: entry.vendorId,
          productId: entry.productId,
          isActive: true,
          validFrom: { $lte: new Date(entry.validTo) },
          validTo: { $gte: new Date(entry.validFrom) }
        });

        if (existing) {
          results.skipped++;
          results.errors.push(`Skipped: ${entry.productId} - overlapping rate card exists`);
          continue;
        }

        const rateCard = new VendorRateCard({ ...entry, ...(req.user._id !== 'admin' && { createdBy: req.user._id }) });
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

// Get all rate cards with filters
exports.getAll = async (req, res) => {
  try {
    const { vendorId, productId, isActive, expired, search, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (vendorId) filter.vendorId = vendorId;
    if (productId) filter.productId = productId;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const now = new Date();
    if (expired === 'true') {
      filter.validTo = { $lt: now };
    } else if (expired === 'false') {
      filter.validTo = { $gte: now };
      filter.validFrom = { $lte: now };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const rateCards = await VendorRateCard.find(filter)
      .populate('vendorId', 'companyName vendorCode')
      .populate('productId', 'name sku categoryId pricing')
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await VendorRateCard.countDocuments(filter);

    res.json({
      success: true,
      data: rateCards,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get single rate card
exports.getById = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findById(req.params.id)
      .populate('vendorId', 'companyName vendorCode')
      .populate('productId', 'name sku categoryId pricing')
      .populate('createdBy', 'firstName lastName');

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update rate card
exports.update = async (req, res) => {
  try {
    // Don't allow changing vendorId/productId — create a new one instead
    const { vendorId, productId, createdBy, ...updateData } = req.body;

    const rateCard = await VendorRateCard.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    )
      .populate('vendorId', 'companyName vendorCode')
      .populate('productId', 'name sku');

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Deactivate rate card
exports.deactivate = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    res.json({ success: true, message: 'Rate card deactivated', data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete rate card
exports.remove = async (req, res) => {
  try {
    const rateCard = await VendorRateCard.findByIdAndDelete(req.params.id);
    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }
    res.json({ success: true, message: 'Rate card deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Price lookup: get effective price for vendor + product + city + qty
exports.priceLookup = async (req, res) => {
  try {
    const { vendorId, productId, city, quantity } = req.query;

    if (!vendorId || !productId) {
      return res.status(400).json({ success: false, error: 'vendorId and productId are required' });
    }

    const rateCard = await VendorRateCard.getActiveRateCard(vendorId, productId);

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'No active rate card found' });
    }

    const effectivePrice = rateCard.getEffectivePrice(city, parseInt(quantity) || 1);
    const gstAmount = effectivePrice * (rateCard.gstRate / 100);

    res.json({
      success: true,
      data: {
        vendorId,
        productId,
        basePrice: rateCard.basePrice,
        effectivePrice,
        gstRate: rateCard.gstRate,
        gstAmount,
        totalPrice: effectivePrice + gstAmount,
        hsnCode: rateCard.hsnCode,
        unit: rateCard.unit,
        moq: rateCard.moq,
        leadTimeDays: rateCard.leadTimeDays,
        validFrom: rateCard.validFrom,
        validTo: rateCard.validTo,
        appliedCity: city || null,
        appliedQuantity: parseInt(quantity) || 1
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get rate card summary stats
exports.getStats = async (req, res) => {
  try {
    const now = new Date();

    const [total, active, expired, vendorCount] = await Promise.all([
      VendorRateCard.countDocuments(),
      VendorRateCard.countDocuments({ isActive: true, validFrom: { $lte: now }, validTo: { $gte: now } }),
      VendorRateCard.countDocuments({ $or: [{ isActive: false }, { validTo: { $lt: now } }] }),
      VendorRateCard.distinct('vendorId', { isActive: true }).then(ids => ids.length)
    ]);

    res.json({
      success: true,
      data: { total, active, expired, vendorsWithRateCards: vendorCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
