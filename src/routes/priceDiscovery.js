/**
 * Price Discovery integration routes.
 *
 * Machine-to-machine endpoints consumed by the separate price-discovery
 * service. All routes sit behind `serviceAuth` (a dedicated service JWT),
 * never the human `authenticate` middleware. Mounted at
 * /api/v1/price-discovery in app.js.
 *
 * Additive only — reuses existing models via priceDiscoveryController and
 * touches no existing route.
 */

const express = require('express');
const { serviceAuth } = require('../middleware/serviceAuth');
const {
  getPublicProducts,
  getPublicCategories,
  calculatePricing,
  ensureLead,
} = require('../controllers/priceDiscoveryController');

const router = express.Router();

// Every price-discovery endpoint requires the service token.
router.use(serviceAuth);

// Anonymous browse (price-less) — the buyer's catalogue.
router.get('/products', getPublicProducts);
router.get('/categories', getPublicCategories);

// Bulk pricing for an RFQ (service-authenticated; prices returned here only).
router.post('/pricing/calculate', calculatePricing);

// Idempotent lead/customer upsert by verified work email.
router.post('/customers/ensure-lead', ensureLead);

module.exports = router;
