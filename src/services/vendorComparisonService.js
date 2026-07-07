const Vendor = require('../models/Vendor');
const VendorMapping = require('../models/VendorMapping');
const VendorRateContract = require('../models/VendorRateContract');
const VendorRateCard = require('../models/VendorRateCard');
const Product = require('../models/Product');
const User = require('../models/User');

// Attach profileImage from User model to each result's vendor object
async function attachProfileImages(results) {
  if (!results.length) return;
  const vendorIds = results.map(r => r.vendor._id);
  const users = await User.find({ vendorId: { $in: vendorIds }, userType: 'vendor' }).select('vendorId profileImage').lean();
  const map = {};
  users.forEach(u => { map[u.vendorId.toString()] = u.profileImage || null; });
  results.forEach(r => { r.vendor.profileImage = map[r.vendor._id.toString()] || null; });
}

// Scoring weights (total = 1.0)
const WEIGHTS = {
  PRICE: 0.35,
  LEAD_TIME: 0.20,
  ON_TIME_DELIVERY: 0.20,
  RATING: 0.15,
  SLA_COMPLIANCE: 0.10
};

/**
 * Compare vendors for a given product + location + quantity
 * Returns ranked list with pricing from contracts (priority) then rate cards
 */
async function compareVendors({ productId, city, state, pincode, quantity = 1 }) {
  const product = await Product.findById(productId).select('name sku categoryId');
  if (!product) throw new Error('Product not found');

  // 1. Find all active vendor mappings that can service this location/category
  const mappings = await VendorMapping.find({ isActive: true }).populate('vendorId');

  const eligible = [];

  for (const mapping of mappings) {
    const vendor = mapping.vendorId;
    if (!vendor || !vendor.isActive || !['active', 'approved'].includes(vendor.status)) continue;

    // Check location serviceability
    if (!mapping.canServiceLocation(city, state, pincode)) continue;

    // Check category match
    if (product.categoryId) {
      const hasCategory = mapping.categories.some(
        c => c.isActive && c.categoryId.toString() === product.categoryId.toString()
      );
      if (!hasCategory) continue;
    }

    eligible.push({ vendor, mapping });
  }

  if (eligible.length === 0) return { vendors: [], bestVendor: null, product };

  // 2. Get pricing for each vendor: contract first, then rate card, then null
  const results = [];

  for (const { vendor, mapping } of eligible) {
    let priceSource = null;
    let effectivePrice = null;
    let gstRate = 0;
    let hsnCode = '';
    let unit = 'pcs';
    let moq = 1;

    // Try rate contract first (highest priority)
    const contract = await VendorRateContract.getActiveContract(vendor._id, productId);
    if (contract) {
      const locked = contract.getLockedPrice(productId, city);
      if (locked) {
        effectivePrice = locked.price;
        gstRate = locked.gstRate;
        hsnCode = locked.hsnCode || '';
        unit = locked.unit;
        moq = locked.moq;
        priceSource = { type: 'contract', contractNumber: contract.contractNumber, contractId: contract._id, version: contract.version };
      }
    }

    // Fallback to rate card
    if (!effectivePrice) {
      const rateCard = await VendorRateCard.getActiveRateCard(vendor._id, productId);
      if (rateCard) {
        effectivePrice = rateCard.getEffectivePrice(city, quantity);
        gstRate = rateCard.gstRate;
        hsnCode = rateCard.hsnCode || '';
        unit = rateCard.unit;
        moq = rateCard.moq;
        priceSource = { type: 'rate_card', rateCardId: rateCard._id };
      }
    }

    // Calculate scores
    const leadTimeDays = mapping.leadTimeDays || vendor.leadTimeDays || 7;
    const perf = vendor.performance || {};

    const priceScore = effectivePrice ? calculatePriceScore(effectivePrice) : 0;
    const leadTimeScore = calculateLeadTimeScore(leadTimeDays);
    const onTimeScore = perf.onTimeDeliveryRate || 0;
    const ratingScore = ((perf.averageRating || 0) / 5) * 100;
    const slaScore = perf.slaComplianceRate || 0;

    const totalScore = (
      priceScore * WEIGHTS.PRICE +
      leadTimeScore * WEIGHTS.LEAD_TIME +
      onTimeScore * WEIGHTS.ON_TIME_DELIVERY +
      ratingScore * WEIGHTS.RATING +
      slaScore * WEIGHTS.SLA_COMPLIANCE
    );

    const gstAmount = effectivePrice ? effectivePrice * (gstRate / 100) : 0;

    results.push({
      vendor: {
        _id: vendor._id,
        vendorCode: vendor.vendorCode,
        companyName: vendor.companyName,
        city: vendor.address?.city,
        state: vendor.address?.state,
      },
      pricing: {
        effectivePrice,
        gstRate,
        gstAmount,
        totalWithGst: effectivePrice ? effectivePrice + gstAmount : null,
        hsnCode,
        unit,
        moq,
        source: priceSource,
        hasPricing: !!effectivePrice
      },
      delivery: {
        leadTimeDays,
        expectedDeliveryDate: new Date(Date.now() + leadTimeDays * 86400000).toISOString().split('T')[0]
      },
      performance: {
        totalOrders: perf.totalOrders || 0,
        completedOrders: perf.completedOrders || 0,
        onTimeDeliveryRate: perf.onTimeDeliveryRate || 0,
        averageRating: perf.averageRating || 0,
        acceptanceRate: perf.acceptanceRate || 0,
        slaComplianceRate: perf.slaComplianceRate || 0
      },
      scores: {
        price: Math.round(priceScore * 10) / 10,
        leadTime: Math.round(leadTimeScore * 10) / 10,
        onTimeDelivery: Math.round(onTimeScore * 10) / 10,
        rating: Math.round(ratingScore * 10) / 10,
        slaCompliance: Math.round(slaScore * 10) / 10,
        total: Math.round(totalScore * 10) / 10
      },
      capacity: {
        available: mapping.hasCapacity(),
        maxOrdersPerDay: mapping.capacity.maxOrdersPerDay,
        currentOrdersToday: mapping.capacity.currentOrdersToday
      }
    });
  }

  // Sort by total score descending
  results.sort((a, b) => b.scores.total - a.scores.total);
  await attachProfileImages(results);

  // Mark recommendation
  const bestVendor = results.length > 0 ? results[0] : null;

  return {
    product: { _id: product._id, name: product.name, sku: product.sku },
    query: { city, state, pincode, quantity },
    vendors: results,
    bestVendor: bestVendor ? {
      vendorId: bestVendor.vendor._id,
      companyName: bestVendor.vendor.companyName,
      score: bestVendor.scores.total,
      price: bestVendor.pricing.effectivePrice,
      leadTimeDays: bestVendor.delivery.leadTimeDays
    } : null,
    totalEligible: results.length,
    withPricing: results.filter(r => r.pricing.hasPricing).length,
    weights: WEIGHTS
  };
}

/**
 * Compare vendors for multiple products (order-level comparison)
 */
async function compareVendorsForOrder(items, city, state, pincode) {
  const results = [];

  for (const item of items) {
    const comparison = await compareVendors({
      productId: item.productId,
      city,
      state,
      pincode,
      quantity: item.quantity || 1
    });
    results.push({
      ...comparison,
      requestedQuantity: item.quantity || 1
    });
  }

  // Aggregate: find vendor that can serve the most items at best overall score
  const vendorScoreMap = {};
  for (const result of results) {
    for (const v of result.vendors) {
      const vid = v.vendor._id.toString();
      if (!vendorScoreMap[vid]) {
        vendorScoreMap[vid] = {
          vendor: v.vendor,
          itemsCovered: 0,
          totalItems: results.length,
          avgScore: 0,
          totalPrice: 0,
          scores: []
        };
      }
      if (v.pricing.hasPricing) {
        vendorScoreMap[vid].itemsCovered++;
        vendorScoreMap[vid].totalPrice += (v.pricing.effectivePrice || 0) * (result.requestedQuantity || 1);
      }
      vendorScoreMap[vid].scores.push(v.scores.total);
    }
  }

  // Calculate average scores
  const aggregated = Object.values(vendorScoreMap).map((v) => {
    v.avgScore = v.scores.length > 0 ? Math.round((v.scores.reduce((a, b) => a + b, 0) / v.scores.length) * 10) / 10 : 0;
    delete v.scores;
    return v;
  });

  // Sort by items covered desc, then avg score desc
  aggregated.sort((a, b) => b.itemsCovered - a.itemsCovered || b.avgScore - a.avgScore);

  return {
    itemComparisons: results,
    aggregatedVendorRanking: aggregated,
    recommendedVendor: aggregated.length > 0 ? aggregated[0] : null
  };
}

// Price score: lower price = higher score (normalized 0-100)
// Uses a reference of ₹10000 as "expensive" baseline
function calculatePriceScore(price) {
  if (!price || price <= 0) return 0;
  const reference = 10000;
  const score = Math.max(0, Math.min(100, ((reference - price) / reference) * 100 + 50));
  return score;
}

// Lead time score: shorter = higher
function calculateLeadTimeScore(days) {
  if (days <= 1) return 100;
  if (days <= 3) return 90;
  if (days <= 5) return 75;
  if (days <= 7) return 60;
  if (days <= 10) return 40;
  if (days <= 14) return 20;
  return 10;
}

/**
 * Compare vendors by category - find all vendors serving a category and rank them
 */
async function compareVendorsByCategory({ categoryId, city, state, pincode }) {
  const Category = require('../models/Category');
  const category = await Category.findById(categoryId);
  if (!category) throw new Error('Category not found');

  const mappings = await VendorMapping.find({ isActive: true }).populate('vendorId');
  const results = [];

  for (const mapping of mappings) {
    const vendor = mapping.vendorId;
    if (!vendor || !vendor.isActive || !['active', 'approved'].includes(vendor.status)) continue;

    // Check category match
    const hasCategory = mapping.categories.some(
      c => c.isActive && c.categoryId.toString() === categoryId.toString()
    );
    if (!hasCategory) continue;

    // Check location if provided
    if (city || state || pincode) {
      if (!mapping.canServiceLocation(city || '', state || '', pincode || '')) continue;
    }

    const leadTimeDays = mapping.leadTimeDays || vendor.leadTimeDays || 7;
    const perf = vendor.performance || {};

    const leadTimeScore = calculateLeadTimeScore(leadTimeDays);
    const onTimeScore = perf.onTimeDeliveryRate || 0;
    const ratingScore = ((perf.averageRating || 0) / 5) * 100;
    const slaScore = perf.slaComplianceRate || 0;

    // No price score for category-level comparison
    const totalScore = (
      leadTimeScore * 0.30 +
      onTimeScore * 0.30 +
      ratingScore * 0.20 +
      slaScore * 0.20
    );

    results.push({
      vendor: { _id: vendor._id, vendorCode: vendor.vendorCode, companyName: vendor.companyName, city: vendor.address?.city, state: vendor.address?.state },
      delivery: { leadTimeDays },
      performance: { totalOrders: perf.totalOrders || 0, completedOrders: perf.completedOrders || 0, onTimeDeliveryRate: perf.onTimeDeliveryRate || 0, averageRating: perf.averageRating || 0, slaComplianceRate: perf.slaComplianceRate || 0 },
      scores: { leadTime: Math.round(leadTimeScore * 10) / 10, onTimeDelivery: Math.round(onTimeScore * 10) / 10, rating: Math.round(ratingScore * 10) / 10, slaCompliance: Math.round(slaScore * 10) / 10, total: Math.round(totalScore * 10) / 10 },
      capacity: { available: mapping.hasCapacity() }
    });
  }

  results.sort((a, b) => b.scores.total - a.scores.total);
  await attachProfileImages(results);

  return {
    category: { _id: category._id, categoryId: category.categoryId, level1: category.level1MainCategory, level2: category.level2SubCategory },
    query: { city, state, pincode },
    vendors: results,
    bestVendor: results[0] || null,
    totalEligible: results.length
  };
}

/**
 * Compare vendors by city - find all vendors serving a city and rank them
 */
async function compareVendorsByCity({ city }) {
  if (!city) throw new Error('City is required');

  const mappings = await VendorMapping.find({ isActive: true }).populate('vendorId');
  const results = [];

  for (const mapping of mappings) {
    const vendor = mapping.vendorId;
    if (!vendor || !vendor.isActive || !['active', 'approved'].includes(vendor.status)) continue;

    if (!mapping.canServiceLocation(city, '', '')) continue;

    const leadTimeDays = mapping.leadTimeDays || vendor.leadTimeDays || 7;
    const perf = vendor.performance || {};

    const leadTimeScore = calculateLeadTimeScore(leadTimeDays);
    const onTimeScore = perf.onTimeDeliveryRate || 0;
    const ratingScore = ((perf.averageRating || 0) / 5) * 100;
    const slaScore = perf.slaComplianceRate || 0;

    const totalScore = (
      leadTimeScore * 0.30 +
      onTimeScore * 0.30 +
      ratingScore * 0.20 +
      slaScore * 0.20
    );

    // Get categories this vendor serves
    const categoryIds = mapping.categories.filter(c => c.isActive).map(c => c.categoryId);

    results.push({
      vendor: { _id: vendor._id, vendorCode: vendor.vendorCode, companyName: vendor.companyName, city: vendor.address?.city, state: vendor.address?.state },
      delivery: { leadTimeDays },
      performance: { totalOrders: perf.totalOrders || 0, completedOrders: perf.completedOrders || 0, onTimeDeliveryRate: perf.onTimeDeliveryRate || 0, averageRating: perf.averageRating || 0, slaComplianceRate: perf.slaComplianceRate || 0 },
      scores: { leadTime: Math.round(leadTimeScore * 10) / 10, onTimeDelivery: Math.round(onTimeScore * 10) / 10, rating: Math.round(ratingScore * 10) / 10, slaCompliance: Math.round(slaScore * 10) / 10, total: Math.round(totalScore * 10) / 10 },
      capacity: { available: mapping.hasCapacity() },
      categoriesServed: categoryIds.length
    });
  }

  results.sort((a, b) => b.scores.total - a.scores.total);
  await attachProfileImages(results);

  return {
    city,
    vendors: results,
    bestVendor: results[0] || null,
    totalEligible: results.length
  };
}

module.exports = {
  compareVendors,
  compareVendorsForOrder,
  compareVendorsByCategory,
  compareVendorsByCity,
  WEIGHTS
};
