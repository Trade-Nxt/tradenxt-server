const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/invoiceSettingController');

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/', ctrl.getAll);
router.get('/vendors/:customerId', ctrl.getVendorsForCustomer);
router.get('/lookup', ctrl.lookup);
router.post('/', ctrl.upsert);
router.post('/check-batch', ctrl.checkBatch);
router.delete('/:id', ctrl.remove);

module.exports = router;
