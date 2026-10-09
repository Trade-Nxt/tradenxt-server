const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  getForecast,
  getCategoryReport,
  getAllCategoriesReport,
  createSaving,
  getSummary,
  getSavings,
  triggerAlerts
} = require('../controllers/phase3Controller');

const ADMIN_ROLES = ['super_admin', 'central_admin'];

router.get('/price-intelligence/forecast/:productId', authenticate, getForecast);
router.get('/price-intelligence/categories', authenticate, getAllCategoriesReport);
router.get('/price-intelligence/category/:categoryId', authenticate, getCategoryReport);

router.post('/savings', authenticate, createSaving);
router.get('/savings/summary', authenticate, getSummary);
router.get('/savings', authenticate, getSavings);
router.post('/savings/trigger-alerts', authenticate, authorize(ADMIN_ROLES), triggerAlerts);

module.exports = router;
