const ClientRateCard = require('../models/ClientRateCard');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const { logAudit } = require('../services/auditService');

const populate = (q) => q
  .populate('customerId', 'companyName customerCode branchName branchCode customerType')
  .populate('productId', 'name sku images pricing inventory')
  .populate('createdBy', 'firstName lastName');

const findSorted = (filter) =>
  populate(ClientRateCard.find(filter).sort({ createdAt: -1 }));

// ── Create ───────────────────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const { customerId, productId, validFrom, validTo } = req.body;

    const customer = await Customer.findById(customerId);
    if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    // Check for overlapping active rate card
    const existing = await ClientRateCard.findOne({
      customerId, productId, isActive: true,
      validFrom: { $lte: new Date(validTo) },
      validTo: { $gte: new Date(validFrom) }
    });
    if (existing) return res.status(400).json({
      success: false,
      error: 'An active rate card already exists for this client + product in the given date range'
    });

    const rateCard = new ClientRateCard({ ...req.body, ...(req.user._id !== 'admin' && { createdBy: req.user._id }) });
    await rateCard.save();

    const populated = await populate(ClientRateCard.findById(rateCard._id));
    res.status(201).json({ success: true, data: populated });

    // Audit: rate card created — resolve root customerId for branch customers
    const isBranch = customer.customerType === 'branch';
    const auditCustomerId = isBranch ? (customer.parentCustomerId || customer.mainAdminId || customer._id) : customer._id;
    const auditBranchId = isBranch ? customer._id : null;
    logAudit({
      customerId: auditCustomerId,
      branchId: auditBranchId,
      actor: req.user,
      category: 'rate_card',
      action: 'rate_card.created',
      description: `Client rate card created for ${customer.companyName} — product: ${product.name}, price: ₹${req.body.basePrice}, valid ${req.body.validFrom} to ${req.body.validTo}`,
      entityType: 'rate_card',
      entityId: rateCard._id,
      entityRef: product.sku || product.name,
      metadata: { productName: product.name, basePrice: req.body.basePrice, validFrom: req.body.validFrom, validTo: req.body.validTo }
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Get all ──────────────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const { customerId, productId, isActive, expired, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (customerId) filter.customerId = customerId;
    if (productId) filter.productId = productId;
    if (isActive === 'true' || isActive === 'false') filter.isActive = isActive === 'true';

    const now = new Date();
    if (expired === 'true') filter.validTo = { $lt: now };
    else if (expired === 'false') { filter.validTo = { $gte: now }; filter.validFrom = { $lte: now }; }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [rateCards, total] = await Promise.all([
      findSorted(filter).skip(skip).limit(parseInt(limit)),
      ClientRateCard.countDocuments(filter)
    ]);

    res.json({ success: true, data: rateCards, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Get single ───────────────────────────────────────────────────
exports.getById = async (req, res) => {
  try {
    const rateCard = await populate(ClientRateCard.findById(req.params.id));
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Update ───────────────────────────────────────────────────────
exports.update = async (req, res) => {
  try {
    const { customerId, productId, createdBy, ...updateData } = req.body;
    const rateCard = await populate(ClientRateCard.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true }));
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, data: rateCard });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Deactivate ───────────────────────────────────────────────────
exports.deactivate = async (req, res) => {
  try {
    const rateCard = await ClientRateCard.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, message: 'Rate card deactivated', data: rateCard });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Delete ───────────────────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const rateCard = await ClientRateCard.findByIdAndDelete(req.params.id);
    if (!rateCard) return res.status(404).json({ success: false, error: 'Rate card not found' });
    res.json({ success: true, message: 'Rate card deleted' });

    // Audit: rate card deleted — resolve root customerId for branch customers
    const rcRawCustomerId = rateCard.customerId?._id || rateCard.customerId;
    if (rcRawCustomerId) {
      let auditCustomerId = rcRawCustomerId;
      let auditBranchId = null;
      try {
        const rcCustomer = await Customer.findById(rcRawCustomerId).select('customerType parentCustomerId mainAdminId');
        if (rcCustomer?.customerType === 'branch') {
          auditCustomerId = rcCustomer.parentCustomerId || rcCustomer.mainAdminId || rcRawCustomerId;
          auditBranchId = rcRawCustomerId;
        }
      } catch { /* non-fatal */ }
      logAudit({
        customerId: auditCustomerId,
        branchId: auditBranchId,
        actor: req.user,
        category: 'rate_card',
        action: 'rate_card.deleted',
        description: `Client rate card deleted`,
        entityType: 'rate_card',
        entityId: rateCard._id
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Price lookup ─────────────────────────────────────────────────
exports.priceLookup = async (req, res) => {
  try {
    const { customerId, productId } = req.query;
    if (!customerId || !productId) return res.status(400).json({ success: false, error: 'customerId and productId are required' });

    const rateCard = await ClientRateCard.getActiveRateCard(customerId, productId);
    if (!rateCard) return res.status(404).json({ success: false, error: 'No active rate card found' });

    const gstAmount = rateCard.basePrice * (rateCard.gstRate / 100);
    res.json({
      success: true,
      data: {
        customerId, productId,
        basePrice: rateCard.basePrice,
        gstRate: rateCard.gstRate,
        gstAmount,
        totalPrice: rateCard.basePrice + gstAmount,
        hsnCode: rateCard.hsnCode,
        unit: rateCard.unit,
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

    const [total, active, inactive, expired, expiringSoon, clientCount] = await Promise.all([
      ClientRateCard.countDocuments(),
      ClientRateCard.countDocuments({ isActive: true, validFrom: { $lte: now }, validTo: { $gte: now } }),
      ClientRateCard.countDocuments({ isActive: false }),
      ClientRateCard.countDocuments({ isActive: true, validTo: { $lt: now } }),
      ClientRateCard.countDocuments({ isActive: true, validTo: { $gte: now, $lte: thirtyDaysFromNow } }),
      ClientRateCard.distinct('customerId', { isActive: true }).then(ids => ids.length)
    ]);

    res.json({ success: true, data: { total, active, inactive, expired, expiringSoon, clientsWithRateCards: clientCount } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// ── Bulk create ─────────────────────────────────────────────────
exports.bulkCreate = async (req, res) => {
  try {
    const { customerId, validFrom, validTo, notes, items } = req.body;

    if (!customerId || !validFrom || !validTo || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'customerId, validFrom, validTo, and items[] are required' });
    }

    const customer = await Customer.findById(customerId);
    if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

    // Validate all productIds exist
    const productIds = items.map(i => i.productId);
    const products = await Product.find({ _id: { $in: productIds } }).lean();
    const productMap = {};
    products.forEach(p => { productMap[p._id.toString()] = p; });

    for (const item of items) {
      const p = productMap[item.productId?.toString()];
      if (!p) {
        return res.status(400).json({ success: false, error: `Product ${item.productId} not found` });
      }
    }

    const created = [];
    const skipped = [];

    for (const item of items) {
      const p = productMap[item.productId.toString()];

      // Overlap check — same logic as single create
      const existing = await ClientRateCard.findOne({
        customerId, productId: item.productId, isActive: true,
        validFrom: { $lte: new Date(validTo) },
        validTo:   { $gte: new Date(validFrom) }
      });
      if (existing) {
        skipped.push({ productId: item.productId, productName: p.name, reason: 'Active rate card already exists for this client + product in the given date range' });
        continue;
      }

      const rateCard = new ClientRateCard({
        customerId,
        productId: item.productId,
        basePrice: item.basePrice,
        unit:      p.inventory?.unit || 'pcs',
        hsnCode:   p.pricing?.hsnCode || '',
        gstRate:   p.pricing?.gstRate ?? 18,
        validFrom,
        validTo,
        notes:     notes || '',
        ...(req.user._id !== 'admin' && { createdBy: req.user._id })
      });
      await rateCard.save();
      const populated = await populate(ClientRateCard.findById(rateCard._id));
      created.push(populated);
    }

    res.status(201).json({ success: true, created, skipped });

    // Audit: bulk rate cards created
    if (created.length > 0) {
      const isBranch = customer.customerType === 'branch';
      const auditCustomerId = isBranch ? (customer.parentCustomerId || customer.mainAdminId || customer._id) : customer._id;
      const auditBranchId = isBranch ? customer._id : null;
      logAudit({
        customerId: auditCustomerId,
        branchId: auditBranchId,
        actor: req.user,
        category: 'rate_card',
        action: 'rate_card.created',
        description: `${created.length} client rate card${created.length > 1 ? 's' : ''} created for ${customer.companyName} — valid ${validFrom} to ${validTo}${skipped.length > 0 ? `, ${skipped.length} skipped` : ''}`,
        entityType: 'rate_card',
        metadata: { count: created.length, skipped: skipped.length, validFrom, validTo }
      });
    }
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

// ── Client-facing: get my rate cards (read-only) ─────────────────
exports.getMyRateCards = async (req, res) => {
  try {
    const user = req.user;
    let customerId = user.customerId?._id || user.customerId;

    if ((user.userType === 'branch_admin' || user.userType === 'central_admin') && user.branchId) {
      customerId = user.branchId._id || user.branchId;
    }

    if (!customerId) return res.status(400).json({ success: false, error: 'No customer associated with this user' });

    const { page = 1, limit = 20 } = req.query;
    const now = new Date();
    const filter = { customerId, isActive: true, validFrom: { $lte: now }, validTo: { $gte: now } };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [rateCards, total] = await Promise.all([
      findSorted(filter).skip(skip).limit(parseInt(limit)),
      ClientRateCard.countDocuments(filter)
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
