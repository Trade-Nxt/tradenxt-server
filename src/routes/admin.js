const express = require('express');
const {
  getDashboard,
  getCustomerAnalytics,
  getOrderAnalytics,
  getProductAnalytics,
  getSystemHealth,
  bulkOperations,
  runScript
} = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All admin routes require authentication and admin role
router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]));

// Dashboard and analytics
router.get('/dashboard', getDashboard);
router.get('/analytics/customers', getCustomerAnalytics);
router.get('/analytics/orders', getOrderAnalytics);
router.get('/analytics/products', getProductAnalytics);

// System management
router.get('/system/health', getSystemHealth);
router.post('/bulk-operations', bulkOperations);
router.post('/run-script', runScript);

module.exports = router;