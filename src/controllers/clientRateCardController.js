const ClientRateCard = require('../models/ClientRateCard');
const Customer = require('../models/Customer');
const Product = require('../models/Product');

// ─── SUPER ADMIN ENDPOINTS ───────────────────────────────────────

// Create rate card
exports.create = async (req, res) => {
  try {
    const { customerId, productId, validFrom, validTo } = req.body;

    const customer = await Customer.findById(customerId);
    if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    // Check for overlapping active rate card
    const existing = await ClientRateCard.findOne({
      customerId,
      productId,
      isActive: true,
      $or: [
        { validFrom: { $lte: new Date(validTo) }, validTo: { $gte: new Date(validFrom) } }
      ]
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        error: 'An active rate card already exists for this customer + product in the given date range'
      });
    }

    const rateCard = new ClientRateCard({
      ...req.body,
      ...(req.user._id !== 'admin' && { createdBy: req.user._id })
    });
    await rateCard.save();

    const populated = await ClientRateCard.findById(rateCard._id)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku')
      .populate('createdBy', 'firstName lastName')
      .populate('branchPricing.branchId', 'branchName branchCode');

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Bulk create
exports.bulkCreate = async (req, res) => {
  try {
    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, error: 'entries array is required' });
    }

    const results = { created: 0, skipped: 0, errors: [] };

    for (const entry of entries) {
      try {
        const existing = await ClientRateCard.findOne({
          customerId: entry.customerId,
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

        const rateCard = new ClientRateCard({ ...entry, ...(req.user._id !== 'admin' && { createdBy: req.user._id }) });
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

// Get all with filters
exports.getAll = async (req, res) => {
  try {
    const { customerId, productId, isActive, expired, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (customerId) filter.customerId = customerId;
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

    const rateCards = await ClientRateCard.find(filter)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku categoryId pricing')
      .populate('createdBy', 'firstName lastName')
      .populate('branchPricing.branchId', 'branchName branchCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await ClientRateCard.countDocuments(filter);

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

// Get single
exports.getById = async (req, res) => {
  try {
    const rateCard = await ClientRateCard.findById(req.params.id)
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku categoryId pricing')
      .populate('createdBy', 'firstName lastName')
      .populate('branchPricing.branchId', 'branchName branchCode');

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Update
exports.update = async (req, res) => {
  try {
    const { customerId, productId, createdBy, ...updateData } = req.body;

    const rateCard = await ClientRateCard.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    )
      .populate('customerId', 'companyName customerCode')
      .populate('productId', 'name sku')
      .populate('branchPricing.branchId', 'branchName branchCode');

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// Deactivate
exports.deactivate = async (req, res) => {
  try {
    const rateCard = await ClientRateCard.findByIdAndUpdate(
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

// Delete
exports.remove = async (req, res) => {
  try {
    const rateCard = await ClientRateCard.findByIdAndDelete(req.params.id);
    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }
    res.json({ success: true, message: 'Rate card deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Price lookup
exports.priceLookup = async (req, res) => {
  try {
    const { customerId, productId, branchId, quantity } = req.query;

    if (!customerId || !productId) {
      return res.status(400).json({ success: false, error: 'customerId and productId are required' });
    }

    const rateCard = await ClientRateCard.getActiveRateCard(customerId, productId);

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'No active rate card found' });
    }

    const effectivePrice = rateCard.getEffectivePrice(branchId, parseInt(quantity) || 1);
    const gstAmount = effectivePrice * (rateCard.gstRate / 100);

    res.json({
      success: true,
      data: {
        customerId,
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
        appliedBranch: branchId || null,
        appliedQuantity: parseInt(quantity) || 1
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Stats
exports.getStats = async (req, res) => {
  try {
    const now = new Date();

    const [total, active, expired, customerCount] = await Promise.all([
      ClientRateCard.countDocuments(),
      ClientRateCard.countDocuments({ isActive: true, validFrom: { $lte: now }, validTo: { $gte: now } }),
      ClientRateCard.countDocuments({ $or: [{ isActive: false }, { validTo: { $lt: now } }] }),
      ClientRateCard.distinct('customerId', { isActive: true }).then(ids => ids.length)
    ]);

    res.json({
      success: true,
      data: { total, active, expired, clientsWithRateCards: customerCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ─── CLIENT-FACING ENDPOINTS (central_admin / branch_admin) ──────

// Get my rate cards
exports.getMyRateCards = async (req, res) => {
  try {
    const { page = 1, limit = 20, productId, isActive } = req.query;
    const user = req.user;

    // Determine customerId: central_admin uses their customerId, branch_admin uses mainAdminId from their branch
    let customerId = user.customerId?._id || user.customerId;

    // For branch admins, the customerId should be the parent (main_admin) customer
    if (user.userType === 'branch_admin' && user.branchId) {
      const branch = await Customer.findById(user.branchId._id || user.branchId);
      if (branch && branch.parentCustomerId) {
        customerId = branch.parentCustomerId;
      }
    }

    if (!customerId) {
      return res.status(400).json({ success: false, error: 'No customer associated with this user' });
    }

    const filter = { customerId };
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (productId) filter.productId = productId;

    const now = new Date();
    // Default to showing only currently valid
    if (!req.query.showAll) {
      filter.isActive = true;
      filter.validFrom = { $lte: now };
      filter.validTo = { $gte: now };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    let rateCards = await ClientRateCard.find(filter)
      .populate('productId', 'name sku categoryId pricing images')
      .populate('branchPricing.branchId', 'branchName branchCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await ClientRateCard.countDocuments(filter);

    // For branch admins, compute effective price for their branch
    if (user.userType === 'branch_admin' && user.branchId) {
      const branchId = (user.branchId._id || user.branchId).toString();
      rateCards = rateCards.map(rc => {
        const obj = rc.toObject();
        obj.effectivePrice = rc.getEffectivePrice(branchId, 1);
        // Remove other branches' pricing for branch admins
        obj.branchPricing = obj.branchPricing.filter(
          bp => bp.branchId?._id?.toString() === branchId || bp.branchId?.toString() === branchId
        );
        return obj;
      });
    }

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

// Get single rate card (client)
exports.getMyRateCardById = async (req, res) => {
  try {
    const user = req.user;
    let customerId = user.customerId?._id || user.customerId;

    if (user.userType === 'branch_admin' && user.branchId) {
      const branch = await Customer.findById(user.branchId._id || user.branchId);
      if (branch && branch.parentCustomerId) {
        customerId = branch.parentCustomerId;
      }
    }

    const rateCard = await ClientRateCard.findOne({ _id: req.params.id, customerId })
      .populate('productId', 'name sku categoryId pricing images')
      .populate('branchPricing.branchId', 'branchName branchCode');

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'Rate card not found' });
    }

    const result = rateCard.toObject();

    if (user.userType === 'branch_admin' && user.branchId) {
      const branchId = (user.branchId._id || user.branchId).toString();
      result.effectivePrice = rateCard.getEffectivePrice(branchId, 1);
      result.branchPricing = result.branchPricing.filter(
        bp => bp.branchId?._id?.toString() === branchId || bp.branchId?.toString() === branchId
      );
    }

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Price lookup (client)
exports.myPriceLookup = async (req, res) => {
  try {
    const user = req.user;
    const { productId, quantity } = req.query;

    let customerId = user.customerId?._id || user.customerId;
    let branchId = null;

    if (user.userType === 'branch_admin' && user.branchId) {
      branchId = (user.branchId._id || user.branchId).toString();
      const branch = await Customer.findById(branchId);
      if (branch && branch.parentCustomerId) {
        customerId = branch.parentCustomerId;
      }
    }

    if (!productId) {
      return res.status(400).json({ success: false, error: 'productId is required' });
    }

    const rateCard = await ClientRateCard.getActiveRateCard(customerId, productId);

    if (!rateCard) {
      return res.status(404).json({ success: false, error: 'No active rate card found' });
    }

    const effectivePrice = rateCard.getEffectivePrice(branchId, parseInt(quantity) || 1);
    const gstAmount = effectivePrice * (rateCard.gstRate / 100);

    res.json({
      success: true,
      data: {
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
        validTo: rateCard.validTo
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
