const express = require('express');
const { getCustomerCatalog, getCustomerCategories } = require('../controllers/catalogController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/products', getCustomerCatalog);
router.get('/categories', getCustomerCategories);

module.exports = router;
