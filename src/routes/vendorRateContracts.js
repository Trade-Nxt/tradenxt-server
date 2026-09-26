const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const { upload } = require('../services/s3Storage');
const controller = require('../controllers/vendorRateContractController');

const router = express.Router();

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/', controller.getAll);
router.post('/upload', upload.single('file'), controller.upload);
router.delete('/:id', controller.remove);

module.exports = router;
