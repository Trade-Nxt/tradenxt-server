const express = require('express');
const {
  generateSalesReport,
  generateCustomerReport,
  generateInventoryReport,
  generateOrderStatusReport
} = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All report routes require authentication and admin role
router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]));

// Report generation endpoints
router.get('/sales', generateSalesReport);
router.get('/customers', generateCustomerReport);
router.get('/inventory', generateInventoryReport);
router.get('/order-status', generateOrderStatusReport);

module.exports = router;