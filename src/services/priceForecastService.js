const PriceHistory = require('../models/PriceHistory');
const Product = require('../models/Product');
const Category = require('../models/Category');

function linearRegression(points) {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: points[0]?.y || 0, r2: 0 };

  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  const yMean = sumY / n;
  const ssTot = points.reduce((s, p) => s + Math.pow(p.y - yMean, 2), 0);
  const ssRes = points.reduce((s, p) => s + Math.pow(p.y - (slope * p.x + intercept), 2), 0);
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;

  return { slope, intercept, r2 };
}

async function forecastProductPrice(productId, forecastDays = 90, lookbackDays = 180) {
  const product = await Product.findById(productId).select('name sku inventory').lean();
  if (!product) throw new Error('Product not found');

  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  const history = await PriceHistory.find({ productId, recordedAt: { $gte: since } })
    .sort({ recordedAt: 1 }).lean();

  if (history.length < 3) {
    return {
      productId, productName: product.name,
      status: 'insufficient_data',
      message: 'Need at least 3 historical price points to forecast.',
      forecast: null
    };
  }

  const origin = new Date(history[0].recordedAt).getTime();
  const lastRecorded = new Date(history[history.length - 1].recordedAt).getTime();
  const useIndex = (lastRecorded - origin) < 86400000;

  const points = history.map((h, i) => ({
    x: useIndex ? i : Math.floor((new Date(h.recordedAt).getTime() - origin) / 86400000),
    y: h.price
  }));

  const { slope, intercept, r2 } = linearRegression(points);
  const currentX = useIndex ? points.length - 1 : Math.floor((Date.now() - origin) / 86400000);
  const currentFit = slope * currentX + intercept;

  const forecastPoints = [];
  for (const days of [7, 14, 30, 60, 90].filter(d => d <= forecastDays)) {
    const futureX = currentX + days;
    forecastPoints.push({
      daysAhead: days,
      date: new Date(Date.now() + days * 86400000).toISOString().split('T')[0],
      forecastedPrice: Math.max(0, Math.round((slope * futureX + intercept) * 100) / 100)
    });
  }

  const dailyChangePct = currentFit > 0 ? (slope / currentFit) * 100 : 0;
  let direction;
  if (dailyChangePct > 0.1) direction = 'increasing';
  else if (dailyChangePct < -0.1) direction = 'decreasing';
  else direction = 'stable';

  return {
    productId, productName: product.name, sku: product.sku,
    unit: product.inventory?.unit,
    status: 'ok',
    currentEstimate: Math.round(currentFit * 100) / 100,
    direction,
    dailyChangePercent: Math.round(dailyChangePct * 1000) / 1000,
    forecastConfidence: Math.round(r2 * 60 + Math.min(history.length / 20, 1) * 40),
    r2: Math.round(r2 * 100) / 100,
    forecast: forecastPoints,
    basedOnDataPoints: history.length,
    lookbackDays
  };
}

async function getCategoryIntelligence(categoryId, lookbackDays = 180) {
  const category = await Category.findById(categoryId).lean();
  if (!category) throw new Error('Category not found');

  const products = await Product.find({ categoryId, isActive: true }).select('_id name sku').lean();
  if (!products.length) return { categoryId, status: 'no_products', message: 'No active products in this category.' };

  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  const productIds = products.map(p => p._id);

  const stats = await PriceHistory.aggregate([
    { $match: { productId: { $in: productIds }, recordedAt: { $gte: since } } },
    {
      $group: {
        _id: '$productId',
        avgPrice: { $avg: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' },
        dataPoints: { $sum: 1 },
        firstPrice: { $first: '$price' },
        lastPrice: { $last: '$price' }
      }
    }
  ]);

  const statsMap = {};
  stats.forEach(s => { statsMap[s._id.toString()] = s; });

  const productIntelligence = products.map(p => {
    const s = statsMap[p._id.toString()];
    if (!s) return null;
    const priceChangePct = s.firstPrice > 0
      ? Math.round(((s.lastPrice - s.firstPrice) / s.firstPrice) * 10000) / 100
      : 0;
    return {
      productId: p._id, name: p.name, sku: p.sku,
      avgPrice: Math.round(s.avgPrice * 100) / 100,
      minPrice: s.minPrice, maxPrice: s.maxPrice,
      priceChangePct, dataPoints: s.dataPoints,
      trend: priceChangePct > 2 ? 'increasing' : priceChangePct < -2 ? 'decreasing' : 'stable'
    };
  }).filter(Boolean);

  if (!productIntelligence.length) {
    return { categoryId, categoryName: category.level2SubCategory, status: 'no_data', message: 'No price history for products in this category.' };
  }

  const allChanges = productIntelligence.map(p => p.priceChangePct);
  const avgCategoryChange = allChanges.reduce((s, c) => s + c, 0) / allChanges.length;
  const categoryAvg = productIntelligence.reduce((s, p) => s + p.avgPrice, 0) / productIntelligence.length;

  const increasing = productIntelligence.filter(p => p.trend === 'increasing').length;
  const decreasing = productIntelligence.filter(p => p.trend === 'decreasing').length;
  const stable = productIntelligence.filter(p => p.trend === 'stable').length;

  let categoryTrend;
  if (increasing > decreasing && increasing > stable) categoryTrend = 'increasing';
  else if (decreasing > increasing && decreasing > stable) categoryTrend = 'decreasing';
  else categoryTrend = 'stable';

  const sorted = [...productIntelligence].sort((a, b) => b.priceChangePct - a.priceChangePct);

  return {
    categoryId,
    categoryName: `${category.level1MainCategory} > ${category.level2SubCategory}`,
    status: 'ok',
    summary: {
      totalProducts: products.length,
      productsWithData: productIntelligence.length,
      categoryAvgPrice: Math.round(categoryAvg * 100) / 100,
      avgPriceChangePct: Math.round(avgCategoryChange * 100) / 100,
      categoryTrend,
      trendBreakdown: { increasing, decreasing, stable }
    },
    topMovers: {
      biggestIncrease: sorted[0] ? { name: sorted[0].name, changePct: sorted[0].priceChangePct } : null,
      biggestDecrease: sorted[sorted.length - 1] ? { name: sorted[sorted.length - 1].name, changePct: sorted[sorted.length - 1].priceChangePct } : null
    },
    products: sorted,
    lookbackDays
  };
}

async function getAllCategoriesIntelligence(lookbackDays = 180) {
  const categories = await Category.find().lean();
  const results = [];
  for (const cat of categories) {
    try {
      const intel = await getCategoryIntelligence(cat._id, lookbackDays);
      if (intel.status === 'ok') results.push(intel);
    } catch { /* skip */ }
  }
  return {
    totalCategories: categories.length,
    categoriesWithData: results.length,
    lookbackDays,
    categories: results.sort((a, b) => Math.abs(b.summary.avgPriceChangePct) - Math.abs(a.summary.avgPriceChangePct))
  };
}

module.exports = { forecastProductPrice, getCategoryIntelligence, getAllCategoriesIntelligence };
