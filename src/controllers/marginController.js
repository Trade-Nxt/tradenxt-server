const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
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
    if (!categoryId) return res.status(400).json({ success: false, error: 'categoryId is required' });
    if (!categoryName || !categoryName.trim()) return res.status(400).json({ success: false, error: 'categoryName is required' });
    const min = Number(marginMin);
    const max = Number(marginMax);
    const def = Number(marginDefault);
    if (isNaN(min) || isNaN(max) || isNaN(def)) return res.status(400).json({ success: false, error: 'marginMin, marginMax and marginDefault must be numbers' });
    if (min > max) return res.status(400).json({ success: false, error: 'marginMin cannot exceed marginMax' });
    if (def < min || def > max) return res.status(400).json({ success: false, error: 'marginDefault must be within marginMin and marginMax band' });
    const data = { categoryId, categoryName: categoryName.trim(), marginMin: min, marginMax: max, marginDefault: def, floorMin: floorMin != null ? Number(floorMin) : 3, updatedBy: req.user?.id };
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
    if (!productId) return res.status(400).json({ success: false, error: 'productId is required' });
    const margin = Number(overrideMargin);
    if (overrideMargin === '' || overrideMargin == null || isNaN(margin)) {
      return res.status(400).json({ success: false, error: 'overrideMargin is required and must be a number' });
    }
    const override = await ItemMarginOverride.findOneAndUpdate(
      { productId },
      { productId, overrideMargin: margin, reason, skipMrpCap: skipMrpCap || false, setBy: req.user?.id, isActive: true },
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


// ─── Price Calculator (test endpoint) ─────────────────────────────────────────

exports.calculatePrice = async (req, res) => {
  try {
    const { productId, vendorPrice } = req.body;
    if (!productId || vendorPrice == null) {
      return res.status(400).json({ success: false, error: 'productId and vendorPrice are required' });
    }
    const result = await MarginEngine.calculate(productId, vendorPrice);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
};

// ─── Margin Exception Report ──────────────────────────────────────────────────

exports.getExceptionReport = async (req, res) => {
  try {
    const categoryMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginMapById = {};
    const marginMapByName = {};
    categoryMargins.forEach(cm => {
      marginMapById[cm.categoryId.toString()] = cm;
      if (cm.categoryName) marginMapByName[cm.categoryName.toLowerCase()] = cm;
    });

    // Build vendor pricing map (productId -> finalPrice), only currently valid entries
    const now = new Date();
    const vendorPricings = await VendorPricing.find({
      isActive: true, referenceType: 'product',
      validFrom: { $lte: now }, validTo: { $gte: now }
    }).lean();
    const vendorPriceMap = {};
    vendorPricings.forEach(vp => { if (vp.productId) vendorPriceMap[vp.productId.toString()] = vp.finalPrice; });

    // Build item override map for fast lookup
    const itemOverrides = await ItemMarginOverride.find({ isActive: true }).lean();
    const overrideProductIds = new Set(itemOverrides.map(o => o.productId.toString()));
    const overrideMap = {};
    itemOverrides.forEach(o => { overrideMap[o.productId.toString()] = o; });

    const allProducts = await Product.find({ isActive: true })
      .populate('categoryId', 'level1MainCategory').lean();

    const products = allProducts.filter(p => {
      if (overrideProductIds.has(p._id.toString())) return true;
      const catId = p.categoryId?._id?.toString() || p.categoryId?.toString();
      const level1 = p.categoryId?.level1MainCategory?.toLowerCase() || '';
      return (catId && marginMapById[catId]) || (level1 && marginMapByName[level1]);
    });

    const exceptions = [];
    for (const product of products) {
      const catId = product.categoryId?._id?.toString() || product.categoryId?.toString();
      const level1 = product.categoryId?.level1MainCategory?.toLowerCase() || '';
      const catMargin = (catId && marginMapById[catId]) || (level1 && marginMapByName[level1]);
      const itemOverride = overrideMap[product._id.toString()];

      if (!catMargin && !itemOverride) continue;

      const vendorPrice = vendorPriceMap[product._id.toString()] ?? product.pricing?.basePrice;
      if (!vendorPrice) continue;

      const marginApplied = itemOverride ? itemOverride.overrideMargin : catMargin.marginDefault;
      const floorMin = catMargin ? catMargin.floorMin : 3;
      const skipMrpCap = itemOverride?.skipMrpCap || false;
      const mrp = product.pricing?.mrp || null;

      let displayPrice = vendorPrice * (1 + marginApplied / 100);
      displayPrice = Math.round(displayPrice * 100) / 100;
      let capped = false;
      let suppressed = false;
      let alert = null;

      if (mrp && mrp > 0 && !skipMrpCap) {
        if (vendorPrice >= mrp * 0.90) {
          suppressed = true;
          displayPrice = null;
          alert = 'Vendor price too close to MRP — no margin possible.';
        } else if (displayPrice > mrp * 0.95) {
          displayPrice = Math.round(mrp * 0.95 * 100) / 100;
          capped = true;
          alert = 'Margin compressed due to MRP cap.';
        }
      }

      if (!suppressed) displayPrice = Math.ceil(displayPrice);
      const effectiveMargin = (!suppressed && vendorPrice > 0)
        ? Math.round(((displayPrice - vendorPrice) / vendorPrice) * 10000) / 100
        : 0;

      if (!suppressed && !capped && effectiveMargin < floorMin) {
        alert = `Effective margin (${effectiveMargin.toFixed(1)}%) below floor (${floorMin}%).`;
      }

      if (suppressed || capped || (!suppressed && !capped && effectiveMargin < floorMin)) {
        const uncappedPrice = Math.ceil(Math.round(vendorPrice * (1 + marginApplied / 100) * 100) / 100);
        exceptions.push({
          productId: product._id,
          productName: product.name,
          sku: product.sku,
          category: product.categoryId?.level1MainCategory || 'Unknown',
          vendorPrice,
          mrp: product.pricing?.mrp,
          displayPrice,
          effectiveMargin,
          marginApplied,
          uncappedPrice,
          suppressed,
          capped,
          alert
        });
      }
    }

    res.json({ success: true, data: exceptions, total: exceptions.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
