const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const { combinedExcelUpload, downloadCombinedTemplate } = require('../controllers/combinedUploadController');
const multer = require('multer');
const excelUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(authenticate);

router.post('/excel-upload',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  excelUpload.single('file'),
  combinedExcelUpload
);

router.get('/excel-template',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  downloadCombinedTemplate
);

module.exports = router;
