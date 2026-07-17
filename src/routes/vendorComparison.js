const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const { compareForProduct, compareForOrder, compareByCategory, compareByCity, downloadScoringPdf, getServiceableCities } = require('../controllers/vendorComparisonController');

const router = express.Router();

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

// GET /api/v1/vendor-comparison/scoring-pdf
router.get('/scoring-pdf', downloadScoringPdf);

// GET /api/v1/vendor-comparison/cities
router.get('/cities', getServiceableCities);

// GET /api/v1/vendor-comparison/by-category?categoryId=...&city=...
router.get('/by-category', compareByCategory);

// GET /api/v1/vendor-comparison/by-city?city=...
router.get('/by-city', compareByCity);

// GET /api/v1/vendor-comparison?productId=...&city=...&quantity=...
router.get('/', compareForProduct);

// POST /api/v1/vendor-comparison/order  { items: [{ productId, quantity }], city, state, pincode }
router.post('/order', compareForOrder);

module.exports = router;
