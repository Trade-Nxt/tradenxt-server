const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const controller = require('../controllers/vendorRateContractController');

const router = express.Router();

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/stats', controller.getStats);
router.get('/price-lookup', controller.priceLookup);
router.post('/check-expiry', controller.checkExpiry);
router.get('/', controller.getAll);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.put('/:id', controller.update);
router.post('/:id/approve', controller.approve);
router.post('/:id/terminate', controller.terminate);
router.post('/:id/revise', controller.revise);
router.delete('/:id', controller.remove);

module.exports = router;
