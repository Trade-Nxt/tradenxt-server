const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/marginController');

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

// Category Margin Master
router.get('/category', ctrl.getCategoryMargins);
router.post('/category', ctrl.upsertCategoryMargin);
router.delete('/category/:id', ctrl.deleteCategoryMargin);

// Item-level Override
router.get('/item-override', ctrl.getItemOverrides);
router.post('/item-override', ctrl.upsertItemOverride);
router.delete('/item-override/:id', ctrl.deleteItemOverride);

// Client Margin Profile
router.get('/client-profile', ctrl.getClientProfiles);
router.post('/client-profile', ctrl.upsertClientProfile);
router.delete('/client-profile/:id', ctrl.deleteClientProfile);

// Price Calculator (test/preview)
router.post('/calculate', ctrl.calculatePrice);

// Margin Exception Report
router.get('/exceptions', ctrl.getExceptionReport);

module.exports = router;
