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
  getVendorStats
} = require('../controllers/vendorController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Super admin only routes
router.post('/', authorize([USER_ROLES.SUPER_ADMIN]), createVendor);
router.get('/stats', authorize([USER_ROLES.SUPER_ADMIN]), getVendorStats);
router.get('/', authorize([USER_ROLES.SUPER_ADMIN]), getVendors);
router.get('/:id', authorize([USER_ROLES.SUPER_ADMIN]), getVendor);
router.put('/:id', authorize([USER_ROLES.SUPER_ADMIN]), updateVendor);
router.delete('/:id', authorize([USER_ROLES.SUPER_ADMIN]), deleteVendor);
router.post('/:id/verify', authorize([USER_ROLES.SUPER_ADMIN]), verifyVendor);
router.post('/:id/block', authorize([USER_ROLES.SUPER_ADMIN]), blockVendor);
router.post('/:id/documents', authorize([USER_ROLES.SUPER_ADMIN]), upload.single('document'), uploadVendorDocument);

module.exports = router;
