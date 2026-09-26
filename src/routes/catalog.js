const express = require('express');
const { getCustomerCatalog, getCustomerProduct, getCustomerCategories, getAdminCustomerCatalog } = require('../controllers/catalogController');
const { authenticate, hidePricingForBranchAdmin, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);

// Apply pricing filter middleware to hide prices from branch admins
router.use(hidePricingForBranchAdmin);

router.get('/products', getCustomerCatalog);
router.get('/products/:id', getCustomerProduct);
router.get('/categories', getCustomerCategories);

// Admin-facing: view assigned products for a specific customer (read-only)
router.get('/admin/customer-products',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getAdminCustomerCatalog
);

module.exports = router;
