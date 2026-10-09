const { forecastProductPrice, getCategoryIntelligence, getAllCategoriesIntelligence } = require('../services/priceForecastService');
const { recordSaving, getSavingsSummary, getSavingsRecords } = require('../services/savingsTrackingService');
const { runMarketAlertCheck } = require('../jobs/marketAlertJob');

async function getForecast(req, res) {
  try {
    const { productId } = req.params;
    const { forecastDays = 90, lookbackDays = 180 } = req.query;
    const result = await forecastProductPrice(productId, parseInt(forecastDays), parseInt(lookbackDays));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function getCategoryReport(req, res) {
  try {
    const { categoryId } = req.params;
    const { lookbackDays = 180 } = req.query;
    const result = await getCategoryIntelligence(categoryId, parseInt(lookbackDays));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function getAllCategoriesReport(req, res) {
  try {
    const { lookbackDays = 180 } = req.query;
    const result = await getAllCategoriesIntelligence(parseInt(lookbackDays));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function createSaving(req, res) {
  try {
    const {
      productId, vendorId, initialQuote, finalPrice,
      quantity, marketPriceAtTime, aiRecommendationUsed, aiSuggestedTarget, notes
    } = req.body;

    if (!productId || !initialQuote || !finalPrice) {
      return res.status(400).json({ success: false, error: 'productId, initialQuote and finalPrice are required' });
    }

    const saving = await recordSaving({
      productId, vendorId,
      customerId: req.user.customerId,
      createdBy: req.user._id,
      initialQuote: parseFloat(initialQuote),
      finalPrice: parseFloat(finalPrice),
      quantity: parseInt(quantity) || 1,
      marketPriceAtTime: marketPriceAtTime ? parseFloat(marketPriceAtTime) : null,
      aiRecommendationUsed: aiRecommendationUsed || false,
      aiSuggestedTarget: aiSuggestedTarget ? parseFloat(aiSuggestedTarget) : null,
      notes
    });

    res.status(201).json({ success: true, data: saving });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function getSummary(req, res) {
  try {
    const { vendorId, productId, startDate, endDate } = req.query;
    const customerId = req.user.customerId || null;
    const result = await getSavingsSummary({ customerId, vendorId, productId, startDate, endDate });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function getSavings(req, res) {
  try {
    const { vendorId, productId, page = 1, limit = 20 } = req.query;
    const customerId = req.user.customerId || null;
    const result = await getSavingsRecords({ customerId, vendorId, productId }, parseInt(page), parseInt(limit));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

async function triggerAlerts(req, res) {
  try {
    const result = await runMarketAlertCheck();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = { getForecast, getCategoryReport, getAllCategoriesReport, createSaving, getSummary, getSavings, triggerAlerts };
