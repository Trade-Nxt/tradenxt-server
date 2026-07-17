const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const ClientMarginProfile = require('../models/ClientMarginProfile');
const Product = require('../models/Product');

class MarginEngine {
  /**
   * Calculate TradeNXT display price for a product given a vendor price.
   * Applies: Layer1 (category) → Layer2 (item override) → Layer3 (client adjustment) → Layer4 (MRP cap)
   * 
   * Returns: { displayPrice, effectiveMargin, vendorPrice, mrp, capped, suppressed, alert }
   */
  static async calculate(productId, vendorPrice, customerId = null) {
    const product = await Product.findById(productId).populate('categoryId');
    if (!product) throw new Error('Product not found');

    const mrp = product.pricing?.mrp || null;
    const categoryId = product.categoryId?._id || product.categoryId;
    const level1Name = product.categoryId?.level1MainCategory || '';

    // Layer 1: Category default margin — match by exact categoryId OR by level1 name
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
    if (itemOverride) {
      marginPercent = itemOverride.overrideMargin;
    }
    const skipMrpCap = itemOverride?.skipMrpCap || false;

    // Layer 3: Client-level adjustment
    if (customerId) {
      const clientProfile = await ClientMarginProfile.findOne({ customerId, isActive: true });
      if (clientProfile) {
        let appliesToCategory = clientProfile.categories.length === 0;
        if (!appliesToCategory) {
          // Check exact match first
          appliesToCategory = clientProfile.categories.some(c => c.toString() === categoryId.toString());
          // If no exact match, resolve stored categories to level1 and check by level1 name
          if (!appliesToCategory && level1Name) {
            const Category = require('../models/Category');
            const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
            appliesToCategory = profileCats.some(c => c.level1MainCategory?.toLowerCase() === level1Name.toLowerCase());
          }
        }
        if (appliesToCategory) {
          marginPercent = marginPercent + clientProfile.marginAdjustment; // adjustment is negative
          if (marginPercent < 0) marginPercent = 0;
        }
      }
    }

    // Calculate candidate display price
    let displayPrice = vendorPrice * (1 + marginPercent / 100);
    displayPrice = Math.round(displayPrice * 100) / 100;
    let capped = false;
    let suppressed = false;
    let alert = null;

    // Layer 4: MRP auto-cap (only if MRP exists and not overridden)
    if (mrp && mrp > 0 && !skipMrpCap) {
      const mrpCap = mrp * 0.95;
      const vendorFloor = mrp * 0.90;

      // Step 2c: Vendor price too close to MRP — no margin possible
      if (vendorPrice >= vendorFloor) {
        return {
          displayPrice: null,
          effectiveMargin: 0,
          vendorPrice,
          mrp,
          capped: false,
          suppressed: true,
          alert: 'Vendor price too close to MRP — no margin possible. Seek alternate vendor or delist.'
        };
      }

      // Step 2b: Display price exceeds MRP cap — auto-cap
      if (displayPrice > mrpCap) {
        displayPrice = mrpCap;
        capped = true;
        alert = 'Margin compressed on this item due to MRP cap.';
      }
    }

    // Calculate effective margin after any capping
    const effectiveMargin = vendorPrice > 0 ? ((displayPrice - vendorPrice) / vendorPrice) * 100 : 0;

    // Check if effective margin falls below floor
    if (effectiveMargin < catMargin.floorMin && !suppressed) {
      alert = alert || `Effective margin (${effectiveMargin.toFixed(1)}%) below floor (${catMargin.floorMin}%). Review needed.`;
    }

    return {
      displayPrice: Math.ceil(Math.round(displayPrice * 100) / 100),
      effectiveMargin: Math.round(effectiveMargin * 100) / 100,
      marginApplied: marginPercent,
      vendorPrice,
      mrp,
      capped,
      suppressed: false,
      alert
    };
  }

  /**
   * Bulk calculate for multiple products (used when building client catalog)
   */
  static async calculateBulk(items, customerId = null) {
    const results = [];
    for (const item of items) {
      const result = await this.calculate(item.productId, item.vendorPrice, customerId);
      results.push({ ...result, productId: item.productId });
    }
    return results;
  }
}

module.exports = MarginEngine;
