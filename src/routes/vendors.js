const express = require('express');
const {
  createVendor,
  getVendors,
  getVendor,
  updateVendor,
  deleteVendor,
  verifyVendor,
  blockVendor,
  uploadVendorDocument,
  uploadVendorLogo,
  getVendorStats,
  setVendorPassword,
  getVendorCredentials,
  unlockVendorAccount,
  retryCreateVendorUser,
  getVendorScoreboard
} = require('../controllers/vendorController');
const VendorMapping = require('../models/VendorMapping');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/s3Storage');
const { USER_ROLES } = require('../config/constants');
const { downloadTemplate, validateBulkVendors, importBulkVendors } = require('../controllers/bulkVendorController');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Bulk vendor routes — must be before /:id
router.get('/bulk/template', authorize([USER_ROLES.SUPER_ADMIN]), downloadTemplate);
router.post('/bulk/validate', authorize([USER_ROLES.SUPER_ADMIN]), validateBulkVendors);
router.post('/bulk/import', authorize([USER_ROLES.SUPER_ADMIN]), importBulkVendors);

// Super admin only routes
router.post('/', authorize([USER_ROLES.SUPER_ADMIN]), createVendor);
router.get('/stats', authorize([USER_ROLES.SUPER_ADMIN]), getVendorStats);
router.get('/scoreboard', authorize([USER_ROLES.SUPER_ADMIN]), getVendorScoreboard);

// Recalculate all vendor scores (admin trigger)
router.post('/recalculate-scores', authorize([USER_ROLES.SUPER_ADMIN]), async (req, res) => {
  try {
    const { recalculateAllVendorScores } = require('../services/vendorScoringService');
    const results = await recalculateAllVendorScores();
    res.json({ success: true, message: `${results.length} vendor scores recalculated`, data: results });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});
router.get('/', authorize([USER_ROLES.SUPER_ADMIN]), getVendors);
router.get('/:id/credentials', authorize([USER_ROLES.SUPER_ADMIN]), getVendorCredentials);
router.post('/:id/retry-user', authorize([USER_ROLES.SUPER_ADMIN]), retryCreateVendorUser);
router.post('/:id/set-password', authorize([USER_ROLES.SUPER_ADMIN]), setVendorPassword);
router.post('/:id/unlock', authorize([USER_ROLES.SUPER_ADMIN]), unlockVendorAccount);
router.post('/:id/verify', authorize([USER_ROLES.SUPER_ADMIN]), verifyVendor);
router.post('/:id/block', authorize([USER_ROLES.SUPER_ADMIN]), blockVendor);
router.post('/:id/documents', authorize([USER_ROLES.SUPER_ADMIN]), upload.single('document'), uploadVendorDocument);
router.post('/:id/logo', authorize([USER_ROLES.SUPER_ADMIN]), upload.single('logo'), uploadVendorLogo);

// Vendor mapping routes
router.get('/:id/mapping', authorize([USER_ROLES.SUPER_ADMIN]), async (req, res) => {
  try {
    const mapping = await VendorMapping.findOne({ vendorId: req.params.id })
      .populate('categories.categoryId', 'level1MainCategory level2SubCategory level3ProductType');
    if (!mapping) return res.status(404).json({ success: false, error: 'Vendor mapping not found' });
    res.json({ success: true, data: mapping });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.put('/:id/mapping', authorize([USER_ROLES.SUPER_ADMIN]), async (req, res) => {
  try {
    const { categories, serviceableLocations, capacity, leadTimeDays, minimumOrderValue, pricingTier, isActive } = req.body;
    let mapping = await VendorMapping.findOne({ vendorId: req.params.id });
    if (!mapping) {
      mapping = new VendorMapping({ vendorId: req.params.id });
    }
    if (categories !== undefined) mapping.categories = categories;
    if (serviceableLocations !== undefined) mapping.serviceableLocations = serviceableLocations;
    if (capacity !== undefined) {
      mapping.capacity.maxOrdersPerDay = capacity.maxOrdersPerDay ?? mapping.capacity.maxOrdersPerDay;
      mapping.capacity.maxOrderValuePerDay = capacity.maxOrderValuePerDay ?? mapping.capacity.maxOrderValuePerDay;
    }
    if (leadTimeDays !== undefined) mapping.leadTimeDays = leadTimeDays;
    if (minimumOrderValue !== undefined) mapping.minimumOrderValue = minimumOrderValue;
    if (pricingTier !== undefined) mapping.pricingTier = pricingTier;
    if (isActive !== undefined) mapping.isActive = isActive;
    await mapping.save();
    res.json({ success: true, data: mapping });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Generic /:id routes last so sub-routes above always match first
router.get('/:id', authorize([USER_ROLES.SUPER_ADMIN]), getVendor);
router.put('/:id', authorize([USER_ROLES.SUPER_ADMIN]), updateVendor);
router.delete('/:id', authorize([USER_ROLES.SUPER_ADMIN]), deleteVendor);

module.exports = router;
