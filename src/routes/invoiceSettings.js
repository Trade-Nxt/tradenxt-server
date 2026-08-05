const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/invoiceSettingController');

router.use(authenticate);

// Customer-facing: returns the live payment terms for the logged-in customer
router.get('/my', ctrl.myTerms);

router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/', ctrl.getAll);
router.get('/lookup', ctrl.lookup);
router.post('/check-batch', ctrl.checkBatch);
router.post('/', ctrl.upsert);
router.delete('/:id', ctrl.remove);

module.exports = router;
