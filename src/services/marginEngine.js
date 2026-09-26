const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const Product = require('../models/Product');

class MarginEngine {
  /**
   * Calculate TradeNXT display price for a product given a vendor price.
   * Applies: Layer1 (category) → Layer2 (item override) → Layer3 (MRP cap)
   * Rate cards always take priority and bypass this engine entirely.
   *
   * Returns: { displayPrice, effectiveMargin, vendorPrice, mrp, capped, suppressed, alert }
   */
  static async calculate(productId, vendorPrice) {
    const product = await Product.findById(productId).populate('categoryId');
    if (!product) throw new Error('Product not found');

    const mrp = product.pricing?.mrp || null;
    const categoryId = product.categoryId?._id || product.categoryId;
    const level1Name = product.categoryId?.level1MainCategory || '';

    // Layer 1: Category default margin
    let catMargin = await CategoryMargin.findOne({ categoryId, isActive: true });
    if (!catMargin && level1Name) {
      const escaped = level1Name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      catMargin = await CategoryMargin.findOne({ categoryName: { $regex: new RegExp(`^${escaped}$`, 'i') }, isActive: true });
    }
    if (!catMargin) {
      return { suppressed: true, alert: 'No margin configuration for this category. Cannot display item.' };
    }
    let marginPercent = catMargin.marginDefault;

    // Layer 2: Item-level override
    const itemOverride = await ItemMarginOverride.findOne({ productId, isActive: true });
    if (itemOverride) marginPercent = itemOverride.overrideMargin;
    const skipMrpCap = itemOverride?.skipMrpCap || false;

    // Calculate candidate display price
    let displayPrice = vendorPrice * (1 + marginPercent / 100);
    displayPrice = Math.round(displayPrice * 100) / 100;
    let capped = false;
    let alert = null;

    // Layer 3: MRP auto-cap
    if (mrp && mrp > 0 && !skipMrpCap) {
      const mrpCap = mrp * 0.95;
      const vendorFloor = mrp * 0.90;

      if (vendorPrice >= vendorFloor) {
        return {
          displayPrice: null, effectiveMargin: 0, vendorPrice, mrp,
          marginApplied: marginPercent,
          capped: false, suppressed: true,
          alert: 'Vendor price too close to MRP — no margin possible. Seek alternate vendor or delist.'
        };
      }

      if (displayPrice > mrpCap) {
        displayPrice = mrpCap;
        capped = true;
        alert = 'Margin compressed on this item due to MRP cap.';
      }
    }

    const effectiveMargin = vendorPrice > 0 ? ((displayPrice - vendorPrice) / vendorPrice) * 100 : 0;

    if (effectiveMargin < catMargin.floorMin) {
      alert = alert || `Effective margin (${effectiveMargin.toFixed(1)}%) below floor (${catMargin.floorMin}%). Review needed.`;
    }

    return {
      displayPrice: Math.ceil(Math.round(displayPrice * 100) / 100),
      effectiveMargin: Math.round(effectiveMargin * 100) / 100,
      marginApplied: marginPercent,
      vendorPrice, mrp, capped, suppressed: false, alert
    };
  }

  static async calculateBulk(items) {
    const results = [];
    for (const item of items) {
      const result = await this.calculate(item.productId, item.vendorPrice);
      results.push({ ...result, productId: item.productId });
    }
    return results;
  }
}

module.exports = MarginEngine;
