const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const ClientMarginProfile = require('../models/ClientMarginProfile');
const MarginEngine = require('../services/marginEngine');
const Product = require('../models/Product');
const VendorPricing = require('../models/VendorPricing');

// ─── Category Margin Master ───────────────────────────────────────────────────

exports.getCategoryMargins = async (req, res) => {
  try {
    const margins = await CategoryMargin.find()
      .populate('categoryId', 'categoryId level1MainCategory level2SubCategory')
      .sort({ categoryName: 1 });
    res.json({ success: true, data: margins });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.upsertCategoryMargin = async (req, res) => {
  try {
    const { categoryId, categoryName, marginMin, marginMax, marginDefault, floorMin } = req.body;
    const data = { categoryId, categoryName, marginMin, marginMax, marginDefault, floorMin: floorMin ?? 3, updatedBy: req.user?.id };
    const margin = await CategoryMargin.findOneAndUpdate(
      { categoryId },
      data,
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, data: margin });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
};

exports.deleteCategoryMargin = async (req, res) => {
  try {
    await CategoryMargin.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Category margin deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Item Margin Override ─────────────────────────────────────────────────────

exports.getItemOverrides = async (req, res) => {
  try {
    const overrides = await ItemMarginOverride.find()
      .populate('productId', 'name sku')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: overrides });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.upsertItemOverride = async (req, res) => {
  try {
    const { productId, overrideMargin, reason, skipMrpCap } = req.body;
    const override = await ItemMarginOverride.findOneAndUpdate(
      { productId },
      { productId, overrideMargin, reason, skipMrpCap: skipMrpCap || false, setBy: req.user?.id, isActive: true },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, data: override });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
};

exports.deleteItemOverride = async (req, res) => {
  try {
    await ItemMarginOverride.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Item override deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Client Margin Profile ────────────────────────────────────────────────────

exports.getClientProfiles = async (req, res) => {
  try {
    const profiles = await ClientMarginProfile.find()
      .populate('customerId', 'companyName customerCode')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: profiles });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.upsertClientProfile = async (req, res) => {
  try {
    const { customerId, marginAdjustment, categories, reason } = req.body;
    const profile = await ClientMarginProfile.findOneAndUpdate(
      { customerId },
      { customerId, marginAdjustment, categories: categories || [], reason, setBy: req.user?.id, isActive: true },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
};

exports.deleteClientProfile = async (req, res) => {
  try {
    await ClientMarginProfile.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Client margin profile deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Price Calculator (test endpoint) ─────────────────────────────────────────

exports.calculatePrice = async (req, res) => {
  try {
    const { productId, vendorPrice, customerId } = req.body;
    if (!productId || vendorPrice == null) {
      return res.status(400).json({ success: false, error: 'productId and vendorPrice are required' });
    }
    const result = await MarginEngine.calculate(productId, vendorPrice, customerId || null);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
};

// ─── Margin Exception Report ──────────────────────────────────────────────────

exports.getExceptionReport = async (req, res) => {
  try {
    const categoryMargins = await CategoryMargin.find({ isActive: true });
    const marginMap = {};
    categoryMargins.forEach(cm => { marginMap[cm.categoryId.toString()] = cm; });

    // Get all products that have vendor pricing
    const vendorPricings = await VendorPricing.find({ isActive: true, referenceType: 'product' })
      .populate({ path: 'productId', select: 'name sku pricing categoryId', populate: { path: 'categoryId', select: 'level1MainCategory' } });

    const exceptions = [];
    for (const vp of vendorPricings) {
      if (!vp.productId) continue;
      const product = vp.productId;
      const catId = product.categoryId?._id?.toString() || product.categoryId?.toString();
      const catMargin = marginMap[catId];
      if (!catMargin) continue;

      const result = await MarginEngine.calculate(product._id, vp.finalPrice, null);
      if (result.suppressed || result.capped || (result.effectiveMargin < catMargin.floorMin)) {
        exceptions.push({
          productId: product._id,
          productName: product.name,
          sku: product.sku,
          category: product.categoryId?.level1MainCategory || 'Unknown',
          vendorPrice: vp.finalPrice,
          mrp: product.pricing?.mrp,
          displayPrice: result.displayPrice,
          effectiveMargin: result.effectiveMargin,
          suppressed: result.suppressed,
          capped: result.capped,
          alert: result.alert
        });
      }
    }

    res.json({ success: true, data: exceptions, total: exceptions.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
