const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const PriceHistory = require('../models/PriceHistory');
const MarketPrice = require('../models/MarketPrice');
const VendorRateCard = require('../models/VendorRateCard');
const VendorPricing = require('../models/VendorPricing');
const VendorOrder = require('../models/VendorOrder');
const Product = require('../models/Product');

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'ap-south-1' });

// ─── Pure Math Helpers ────────────────────────────────────────────────────────

function average(prices) {
  if (!prices.length) return null;
  return prices.reduce((a, b) => a + b, 0) / prices.length;
}

function weightedAverage(entries) {
  const totalQty = entries.reduce((s, e) => s + (e.quantity || 1), 0);
  if (!totalQty) return null;
  return entries.reduce((s, e) => s + e.price * (e.quantity || 1), 0) / totalQty;
}

function median(prices) {
  if (!prices.length) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function standardDeviation(prices) {
  if (prices.length < 2) return 0;
  const avg = average(prices);
  const variance = prices.reduce((s, p) => s + Math.pow(p - avg, 2), 0) / prices.length;
  return Math.sqrt(variance);
}

function movingAverage(prices, window = 3) {
  if (prices.length < window) return average(prices);
  return average(prices.slice(-window));
}

function percentileRank(prices, value) {
  if (!prices.length) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const below = sorted.filter(p => p < value).length;
  return Math.round((below / sorted.length) * 100);
}

function priceChangePercent(oldPrice, newPrice) {
  if (!oldPrice || !newPrice) return null;
  return ((newPrice - oldPrice) / oldPrice) * 100;
}

// ─── Trend Detection ──────────────────────────────────────────────────────────

function detectTrend(chronologicalPrices) {
  if (chronologicalPrices.length < 3) return 'insufficient_data';

  const recent = chronologicalPrices.slice(-Math.min(6, chronologicalPrices.length));
  const xMean = (recent.length - 1) / 2;
  const yMean = average(recent);
  const numerator = recent.reduce((s, y, x) => s + (x - xMean) * (y - yMean), 0);
  const denominator = recent.reduce((s, _, x) => s + Math.pow(x - xMean, 2), 0);
  const slope = denominator !== 0 ? numerator / denominator : 0;

  const slopePercent = yMean ? (slope / yMean) * 100 : 0;
  const volatility = yMean ? (standardDeviation(recent) / yMean) * 100 : 0;

  if (volatility > 10) return 'volatile';
  if (slopePercent > 2) return 'increasing';
  if (slopePercent < -2) return 'decreasing';
  return 'stable';
}

// ─── Confidence Score ─────────────────────────────────────────────────────────

function calculateConfidence(dataPoints, daysSinceLastRecord, hasMarketData) {
  let score = 0;
  if (dataPoints >= 20) score += 40;
  else if (dataPoints >= 10) score += 30;
  else if (dataPoints >= 5) score += 20;
  else if (dataPoints >= 2) score += 10;

  if (daysSinceLastRecord <= 7) score += 40;
  else if (daysSinceLastRecord <= 30) score += 30;
  else if (daysSinceLastRecord <= 90) score += 15;
  else score += 5;

  if (hasMarketData) score += 20;
  return Math.min(score, 100);
}

// ─── Main Intelligence Function ───────────────────────────────────────────────

async function buildPriceIntelligence(productId, options = {}) {
  const { lookbackDays = 180, city } = options;

  const product = await Product.findById(productId).select('name sku inventory').lean();
  if (!product) throw new Error('Product not found');

  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  const historyQuery = { productId, recordedAt: { $gte: since } };
  if (city) historyQuery['location.city'] = { $regex: new RegExp(city, 'i') };

  const history = await PriceHistory.find(historyQuery).sort({ recordedAt: 1 }).lean();
  const marketPrices = await MarketPrice.find({ productId, isActive: true, recordedAt: { $gte: since } })
    .sort({ recordedAt: -1 }).lean();

  const internalPrices = history.map(h => h.price);
  const externalPrices = marketPrices.map(m => m.price);
  const allPrices = [...internalPrices, ...externalPrices];

  if (!allPrices.length) {
    return {
      productId, productName: product.name,
      unit: product.inventory?.unit,
      status: 'no_data',
      message: 'No price history available for this product.',
      statistics: null, trend: null, confidence: 0
    };
  }

  const avg = average(allPrices);
  const wAvg = weightedAverage(history.map(h => ({ price: h.price, quantity: h.quantity })));
  const med = median(allPrices);
  const min = Math.min(...allPrices);
  const max = Math.max(...allPrices);
  const stdDev = standardDeviation(allPrices);
  const movAvg = movingAverage(internalPrices.length >= 3 ? internalPrices : allPrices);
  const volatilityPct = avg ? (stdDev / avg) * 100 : 0;
  const trend = detectTrend(internalPrices.length >= 3 ? internalPrices : allPrices);
  const changePct = priceChangePercent(allPrices[0], allPrices[allPrices.length - 1]);

  const lastRecord = history.length ? history[history.length - 1].recordedAt : marketPrices[0]?.recordedAt;
  const daysSinceLast = lastRecord
    ? Math.floor((Date.now() - new Date(lastRecord).getTime()) / 86400000)
    : 999;
  const confidence = calculateConfidence(allPrices.length, daysSinceLast, marketPrices.length > 0);

  let estimatedPrice = movAvg;
  if (marketPrices.length > 0) {
    estimatedPrice = (movAvg * 0.6 + marketPrices[0].price * 0.4);
  }

  return {
    productId, productName: product.name, sku: product.sku,
    unit: product.inventory?.unit,
    status: 'ok',
    statistics: {
      estimatedCurrentPrice: Math.round(estimatedPrice * 100) / 100,
      average: Math.round(avg * 100) / 100,
      weightedAverage: wAvg ? Math.round(wAvg * 100) / 100 : null,
      median: Math.round(med * 100) / 100,
      min: Math.round(min * 100) / 100,
      max: Math.round(max * 100) / 100,
      movingAverage: Math.round(movAvg * 100) / 100,
      standardDeviation: Math.round(stdDev * 100) / 100,
      volatilityPercent: Math.round(volatilityPct * 100) / 100,
      priceChangePercent: changePct ? Math.round(changePct * 100) / 100 : null,
      dataPoints: allPrices.length,
      internalDataPoints: internalPrices.length,
      externalDataPoints: externalPrices.length,
      lookbackDays,
      lastRecordedAt: lastRecord
    },
    trend, confidence,
    marketPrices: marketPrices.slice(0, 5).map(m => ({
      price: m.price, source: m.sourceLabel || m.source, recordedAt: m.recordedAt
    }))
  };
}

async function benchmarkVendorQuote(productId, vendorQuote, vendorId = null) {
  const intelligence = await buildPriceIntelligence(productId);
  if (intelligence.status === 'no_data') return { ...intelligence, benchmark: null };

  const { estimatedCurrentPrice, average: avg, min, max, weightedAverage } = intelligence.statistics;
  const reference = weightedAverage || avg;

  const deviationFromEstimate = priceChangePercent(estimatedCurrentPrice, vendorQuote);
  const deviationFromAvg = priceChangePercent(reference, vendorQuote);

  const allHistoricalPrices = (await PriceHistory.find({ productId }).select('price').lean())
    .map(h => h.price).sort((a, b) => a - b);

  const percentilePos = percentileRank(allHistoricalPrices, vendorQuote);
  const targetLow = allHistoricalPrices[Math.floor(allHistoricalPrices.length * 0.05)] || min;
  const targetHigh = allHistoricalPrices[Math.floor(allHistoricalPrices.length * 0.25)] || reference;

  let assessment;
  if (deviationFromEstimate <= -5) assessment = 'below_market';
  else if (deviationFromEstimate <= 5) assessment = 'at_market';
  else if (deviationFromEstimate <= 15) assessment = 'above_market';
  else assessment = 'significantly_above_market';

  return {
    ...intelligence,
    benchmark: {
      vendorQuote,
      estimatedMarketPrice: estimatedCurrentPrice,
      deviationFromEstimatePercent: Math.round(deviationFromEstimate * 100) / 100,
      deviationFromAveragePercent: Math.round(deviationFromAvg * 100) / 100,
      percentilePosition: percentilePos,
      assessment,
      negotiationRange: {
        targetLow: Math.round(targetLow * 100) / 100,
        targetHigh: Math.round(targetHigh * 100) / 100,
        suggestedTarget: Math.round(((targetLow + targetHigh) / 2) * 100) / 100
      }
    }
  };
}

async function generateAIInsight(intelligenceReport) {
  const { productName, statistics, trend, benchmark, confidence } = intelligenceReport;
  if (!statistics) return 'Insufficient data to generate insight.';

  const context = benchmark
    ? `Product: ${productName}
Vendor Quote: ₹${benchmark.vendorQuote}
Estimated Market Price: ₹${statistics.estimatedCurrentPrice}
Deviation from Market: ${benchmark.deviationFromEstimatePercent}%
Assessment: ${benchmark.assessment}
Historical Average: ₹${statistics.average}
Historical Range: ₹${statistics.min} – ₹${statistics.max}
Price Trend: ${trend}
Volatility: ${statistics.volatilityPercent}%
Confidence: ${confidence}%
Suggested Negotiation Range: ₹${benchmark.negotiationRange.targetLow} – ₹${benchmark.negotiationRange.targetHigh}`
    : `Product: ${productName}
Estimated Market Price: ₹${statistics.estimatedCurrentPrice}
Historical Average: ₹${statistics.average}
Historical Range: ₹${statistics.min} – ₹${statistics.max}
Price Trend: ${trend}
Volatility: ${statistics.volatilityPercent}%
Price Change (period): ${statistics.priceChangePercent}%
Confidence: ${confidence}%`;

  const prompt = `You are a procurement price intelligence assistant.
Based on the following pre-calculated price data, write a concise 2–3 sentence insight for a procurement buyer.
Do NOT invent any numbers. Only use the data provided.

${context}

Write the insight in plain English. Be direct and actionable.`;

  try {
    const payload = {
      modelId: process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-haiku-20240307-v1:0',
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }]
      })
    };
    const response = await client.send(new InvokeModelCommand(payload));
    const body = JSON.parse(Buffer.from(response.body).toString('utf-8'));
    return body.content?.[0]?.text?.trim() || 'Unable to generate insight.';
  } catch {
    return 'AI insight unavailable at this time.';
  }
}

/**
 * Sync price history from existing VendorRateCards, VendorPricing, and VendorOrders.
 * Run once on setup via POST /api/v1/price-intelligence/sync
 */
async function syncPriceHistoryFromExistingSources() {
  let synced = 0;

  // Sync from VendorRateCards — FIX: use status:'active' not approvalStatus
  const rateCards = await VendorRateCard.find({ status: 'active' })
    .select('vendorId productId basePrice unit createdAt').lean();

  for (const rc of rateCards) {
    const exists = await PriceHistory.findOne({ sourceType: 'vendor_rate_card', sourceId: rc._id });
    if (!exists) {
      await PriceHistory.create({
        productId: rc.productId, vendorId: rc.vendorId,
        price: rc.basePrice, unit: rc.unit,
        sourceType: 'vendor_rate_card', sourceId: rc._id,
        recordedAt: rc.createdAt
      });
      synced++;
    }
  }

  // Sync from VendorPricing
  const pricings = await VendorPricing.find({ isActive: true, referenceType: 'product' })
    .select('vendorId productId finalPrice createdAt').lean();

  for (const vp of pricings) {
    const exists = await PriceHistory.findOne({ sourceType: 'vendor_pricing', sourceId: vp._id });
    if (!exists) {
      await PriceHistory.create({
        productId: vp.productId, vendorId: vp.vendorId,
        price: vp.finalPrice,
        sourceType: 'vendor_pricing', sourceId: vp._id,
        recordedAt: vp.createdAt
      });
      synced++;
    }
  }

  // Sync from VendorOrders (actual purchase prices — most reliable signal)
  const vendorOrders = await VendorOrder.find({
    vendorStatus: { $in: ['delivered', 'dispatched'] }
  }).select('vendorId items createdAt').lean();

  for (const vo of vendorOrders) {
    for (const item of (vo.items || [])) {
      if (!item.productId || !item.unitPrice) continue;
      const exists = await PriceHistory.findOne({ sourceType: 'vendor_order', sourceId: vo._id });
      if (!exists) {
        await PriceHistory.create({
          productId: item.productId, vendorId: vo.vendorId,
          price: item.unitPrice, quantity: item.quantity,
          sourceType: 'vendor_order', sourceId: vo._id,
          recordedAt: vo.createdAt
        });
        synced++;
        break; // one record per vendor order to avoid duplicate sourceId
      }
    }
  }

  // Sync from MarketPrice entries
  const marketPrices = await MarketPrice.find({ isActive: true })
    .select('productId price unit recordedAt').lean();

  for (const mp of marketPrices) {
    const exists = await PriceHistory.findOne({ sourceType: 'market_price', sourceId: mp._id });
    if (!exists) {
      await PriceHistory.create({
        productId: mp.productId,
        price: mp.price, unit: mp.unit,
        sourceType: 'market_price', sourceId: mp._id,
        recordedAt: mp.recordedAt
      });
      synced++;
    }
  }

  const breakdown = {
    vendorRateCards: rateCards.length,
    vendorPricing: pricings.length,
    vendorOrders: vendorOrders.length,
    marketPrices: marketPrices.length,
    newRecordsCreated: synced,
    alreadyExisted: (rateCards.length + pricings.length + vendorOrders.length + marketPrices.length) - synced
  };

  return breakdown;
}

module.exports = {
  buildPriceIntelligence,
  benchmarkVendorQuote,
  generateAIInsight,
  syncPriceHistoryFromExistingSources
};
