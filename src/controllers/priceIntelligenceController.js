const {
  buildPriceIntelligence,
  benchmarkVendorQuote,
  generateAIInsight,
  syncPriceHistoryFromExistingSources
} = require('../services/priceIntelligenceEngine');
const { normalizeProductDescription } = require('../services/productNormalizationService');
const MarketPrice = require('../models/MarketPrice');
const PriceHistory = require('../models/PriceHistory');
const Product = require('../models/Product');

async function getProductIntelligence(req, res) {
  try {
    const { productId } = req.params;
    const { lookbackDays = 180, city, withInsight = 'false' } = req.query;

    const report = await buildPriceIntelligence(productId, { lookbackDays: parseInt(lookbackDays), city });
    if (withInsight === 'true' && report.status === 'ok') {
      report.aiInsight = await generateAIInsight(report);
    }
    res.json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

async function benchmarkQuote(req, res) {
  try {
    const { productId, vendorQuote, vendorId } = req.body;
    if (!productId || !vendorQuote) {
      return res.status(400).json({ success: false, error: 'productId and vendorQuote are required' });
    }
    const report = await benchmarkVendorQuote(productId, parseFloat(vendorQuote), vendorId);
    report.aiInsight = await generateAIInsight(report);
    res.json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

async function normalizeProduct(req, res) {
  try {
    const { description } = req.body;
    if (!description) return res.status(400).json({ success: false, error: 'description is required' });
    const result = await normalizeProductDescription(description);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

async function addMarketPrice(req, res) {
  try {
    const { productId, price, unit, source, sourceLabel, location, notes } = req.body;
    if (!productId || !price || !unit) {
      return res.status(400).json({ success: false, error: 'productId, price, and unit are required' });
    }
    const product = await Product.findById(productId).select('name').lean();
    if (!product) return res.status(404).json({ success: false, error: 'Product not found' });

    const locationVal = location ? { city: location } : undefined;
    const mongoose = require('mongoose');
    const createdBy = mongoose.isValidObjectId(req.user._id) ? req.user._id : undefined;

    const entry = await MarketPrice.create({
      productId, canonicalName: product.name,
      price: parseFloat(price), unit,
      source: source || 'manual', sourceLabel, location: locationVal, notes,
      createdBy
    });

    await PriceHistory.create({
      productId, price: parseFloat(price), unit,
      sourceType: 'market_price', sourceId: entry._id,
      recordedAt: new Date()
    });

    res.status(201).json({ success: true, data: entry });
  } catch (error) {
    console.error('[addMarketPrice] ERROR:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
}

async function getMarketPrices(req, res) {
  try {
    const { productId } = req.params;
    const { limit = 100 } = req.query;
    const query = { isActive: true };
    if (productId) query.productId = productId;
    const prices = await MarketPrice.find(query)
      .populate('productId', 'name sku')
      .sort({ recordedAt: -1 }).limit(parseInt(limit)).lean();
    res.json({ success: true, data: prices });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

async function getPriceHistory(req, res) {
  try {
    const { productId } = req.params;
    const { lookbackDays = 180, vendorId } = req.query;
    const since = new Date(Date.now() - parseInt(lookbackDays) * 24 * 60 * 60 * 1000);
    const query = { productId, recordedAt: { $gte: since } };
    if (vendorId) query.vendorId = vendorId;

    const history = await PriceHistory.find(query)
      .sort({ recordedAt: 1 })
      .populate('vendorId', 'companyName vendorCode')
      .lean();
    res.json({ success: true, data: history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

async function syncPriceHistory(req, res) {
  try {
    const result = await syncPriceHistoryFromExistingSources();
    res.json({ success: true, message: 'Sync completed', data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
}

module.exports = {
  getProductIntelligence,
  benchmarkQuote,
  normalizeProduct,
  addMarketPrice,
  getMarketPrices,
  getPriceHistory,
  syncPriceHistory
};
