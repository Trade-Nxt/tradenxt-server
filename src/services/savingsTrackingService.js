const NegotiationSaving = require('../models/NegotiationSaving');
const Product = require('../models/Product');

async function recordSaving(data) {
  const {
    productId, vendorId, customerId, createdBy,
    initialQuote, finalPrice, quantity, unit,
    marketPriceAtTime, aiRecommendationUsed, aiSuggestedTarget, notes
  } = data;

  const product = await Product.findById(productId).select('name inventory').lean();
  if (!product) throw new Error('Product not found');

  return NegotiationSaving.create({
    productId, vendorId, customerId, createdBy,
    initialQuote, finalPrice,
    quantity: quantity || 1,
    unit: unit || product.inventory?.unit,
    marketPriceAtTime,
    marketDeviationAtTime: marketPriceAtTime
      ? Math.round(((initialQuote - marketPriceAtTime) / marketPriceAtTime) * 10000) / 100
      : null,
    aiRecommendationUsed: aiRecommendationUsed || false,
    aiSuggestedTarget,
    notes
  });
}

async function getSavingsSummary(filters = {}) {
  const { customerId, vendorId, productId, startDate, endDate } = filters;
  const match = {};
  if (customerId) match.customerId = customerId;
  if (vendorId) match.vendorId = vendorId;
  if (productId) match.productId = productId;
  if (startDate || endDate) {
    match.negotiatedAt = {};
    if (startDate) match.negotiatedAt.$gte = new Date(startDate);
    if (endDate) match.negotiatedAt.$lte = new Date(endDate);
  }

  const [summary] = await NegotiationSaving.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalNegotiations: { $sum: 1 },
        totalSavings: { $sum: '$totalSaving' },
        avgSavingPercent: { $avg: '$savingPercent' },
        totalInitialValue: { $sum: { $multiply: ['$initialQuote', '$quantity'] } },
        totalFinalValue: { $sum: { $multiply: ['$finalPrice', '$quantity'] } },
        aiAssistedCount: { $sum: { $cond: ['$aiRecommendationUsed', 1, 0] } },
        avgSavingPerUnit: { $avg: '$savingPerUnit' }
      }
    }
  ]);

  const topProducts = await NegotiationSaving.aggregate([
    { $match: match },
    { $group: { _id: '$productId', totalSavings: { $sum: '$totalSaving' }, negotiations: { $sum: 1 }, avgSavingPct: { $avg: '$savingPercent' } } },
    { $sort: { totalSavings: -1 } },
    { $limit: 5 },
    { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
    { $unwind: { path: '$product', preserveNullAndEmpty: true } },
    { $project: { productName: '$product.name', sku: '$product.sku', totalSavings: 1, negotiations: 1, avgSavingPct: { $round: ['$avgSavingPct', 2] } } }
  ]);

  const monthlyTrend = await NegotiationSaving.aggregate([
    { $match: match },
    { $group: { _id: { year: { $year: '$negotiatedAt' }, month: { $month: '$negotiatedAt' } }, totalSavings: { $sum: '$totalSaving' }, negotiations: { $sum: 1 } } },
    { $sort: { '_id.year': 1, '_id.month': 1 } },
    { $limit: 12 }
  ]);

  return {
    summary: summary ? {
      totalNegotiations: summary.totalNegotiations,
      totalSavings: Math.round(summary.totalSavings * 100) / 100,
      avgSavingPercent: Math.round(summary.avgSavingPercent * 100) / 100,
      totalInitialValue: Math.round(summary.totalInitialValue * 100) / 100,
      totalFinalValue: Math.round(summary.totalFinalValue * 100) / 100,
      aiAssistedCount: summary.aiAssistedCount,
      aiAssistedPercent: Math.round((summary.aiAssistedCount / summary.totalNegotiations) * 100),
      avgSavingPerUnit: Math.round(summary.avgSavingPerUnit * 100) / 100
    } : null,
    topProducts,
    monthlyTrend: monthlyTrend.map(m => ({
      month: `${m._id.year}-${String(m._id.month).padStart(2, '0')}`,
      totalSavings: Math.round(m.totalSavings * 100) / 100,
      negotiations: m.negotiations
    }))
  };
}

async function getSavingsRecords(filters = {}, page = 1, limit = 20) {
  const { customerId, vendorId, productId } = filters;
  const query = {};
  if (customerId) query.customerId = customerId;
  if (vendorId) query.vendorId = vendorId;
  if (productId) query.productId = productId;

  const [records, total] = await Promise.all([
    NegotiationSaving.find(query)
      .sort({ negotiatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('productId', 'name sku')
      .populate('vendorId', 'companyName vendorCode')
      .lean(),
    NegotiationSaving.countDocuments(query)
  ]);

  return { records, total, page, pages: Math.ceil(total / limit) };
}

module.exports = { recordSaving, getSavingsSummary, getSavingsRecords };
