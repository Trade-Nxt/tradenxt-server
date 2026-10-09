const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  getProductIntelligence,
  benchmarkQuote,
  normalizeProduct,
  addMarketPrice,
  getMarketPrices,
  getPriceHistory,
  syncPriceHistory
} = require('../controllers/priceIntelligenceController');

const ADMIN_ROLES = ['super_admin', 'central_admin'];

// FIX: Static routes MUST come before /:productId to avoid Express matching them as productId params

// Benchmark a vendor quote
router.post('/benchmark', authenticate, benchmarkQuote);

// Normalize a raw product description
router.post('/normalize', authenticate, normalizeProduct);

// Market price entries
router.post('/market-prices', authenticate, authorize(ADMIN_ROLES), addMarketPrice);
router.get('/market-prices', authenticate, authorize(ADMIN_ROLES), getMarketPrices);

// Sync price history from existing data sources (admin only)
router.post('/sync', authenticate, authorize(['super_admin']), syncPriceHistory);

// Price history for a product (for charts/trends)
router.get('/history/:productId', authenticate, getPriceHistory);

// Market prices for a product
router.get('/market-prices/:productId', authenticate, getMarketPrices);

// Full price intelligence report — dynamic route LAST
router.get('/:productId', authenticate, getProductIntelligence);

module.exports = router;
