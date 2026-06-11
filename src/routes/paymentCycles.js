const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/paymentCycleController');

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/', ctrl.getAll);
router.get('/:id', ctrl.getById);
router.post('/:id/pay', ctrl.markPaid);

module.exports = router;
