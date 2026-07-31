const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const controller = require('../controllers/vendorRateCardController');

const router = express.Router();
router.use(authenticate);

// ── Vendor: read-only view of their rate cards ───────────────────
router.get('/my-rate-cards', authorize([USER_ROLES.VENDOR]), controller.getMyRateCards);

// ── Admin-only routes ────────────────────────────────────────────
router.use(authorize([USER_ROLES.SUPER_ADMIN]));
router.get('/stats', controller.getStats);
router.get('/price-lookup', controller.priceLookup);
router.get('/', controller.getAll);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.put('/:id', controller.update);
router.patch('/:id/deactivate', controller.deactivate);
router.delete('/:id', controller.remove);

module.exports = router;
