const express = require('express');
const { getCustomerCatalog, getCustomerProduct, getCustomerCategories } = require('../controllers/catalogController');
const { authenticate, hidePricingForBranchAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Apply pricing filter middleware to hide prices from branch admins
router.use(hidePricingForBranchAdmin);

router.get('/products', getCustomerCatalog);
router.get('/products/:id', getCustomerProduct);
router.get('/categories', getCustomerCategories);

module.exports = router;
