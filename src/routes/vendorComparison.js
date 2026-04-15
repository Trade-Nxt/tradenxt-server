const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const { compareForProduct, compareForOrder } = require('../controllers/vendorComparisonController');

const router = express.Router();

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

// GET /api/v1/vendor-comparison?productId=...&city=...&quantity=...
router.get('/', compareForProduct);

// POST /api/v1/vendor-comparison/order  { items: [{ productId, quantity }], city, state, pincode }
router.post('/order', compareForOrder);

module.exports = router;
