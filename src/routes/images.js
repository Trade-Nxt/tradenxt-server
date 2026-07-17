const express = require('express');
const router = express.Router();
const multer = require('multer');
const os = require('os');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const { getUploadUrl, confirmUpload } = require('../controllers/imageController');
const { validateBulkUpload, executeBulkUpload, getBulkUploadStatus } = require('../controllers/bulkImageUploadController');

const zipUpload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 200 * 1024 * 1024 }
});

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.post('/upload-url', getUploadUrl);
router.post('/confirm', confirmUpload);

router.post('/bulk-upload/validate',
  zipUpload.fields([{ name: 'csv', maxCount: 1 }, { name: 'zip', maxCount: 1 }]),
  validateBulkUpload
);
router.post('/bulk-upload/execute', executeBulkUpload);
router.get('/bulk-upload/:jobId/status', getBulkUploadStatus);

module.exports = router;
