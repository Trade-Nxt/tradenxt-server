const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { USER_ROLES } = require('../config/constants');
const {
  uploadCatalogFile,
  getMyUploads,
  getAllUploads,
  downloadFile,
} = require('../controllers/vendorCatalogRequestController');

// Vendor routes
router.post('/upload', authenticate, authorize([USER_ROLES.VENDOR]), upload.single('file'), uploadCatalogFile);
router.get('/my-uploads', authenticate, authorize([USER_ROLES.VENDOR]), getMyUploads);

// Admin routes
router.get('/', authenticate, authorize([USER_ROLES.SUPER_ADMIN]), getAllUploads);
router.get('/:id/download', authenticate, downloadFile);

module.exports = router;
