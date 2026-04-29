const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const controller = require('../controllers/clientRateCardController');

const router = express.Router();

router.use(authenticate);

// ─── Client-facing routes (central_admin + branch_admin) ─────────
router.get('/my-rate-cards', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), controller.getMyRateCards);
router.get('/my-rate-cards/:id', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), controller.getMyRateCardById);
router.get('/my-price-lookup', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), controller.myPriceLookup);

// ─── Super admin routes ──────────────────────────────────────────
router.get('/stats', authorize([USER_ROLES.SUPER_ADMIN]), controller.getStats);
router.get('/price-lookup', authorize([USER_ROLES.SUPER_ADMIN]), controller.priceLookup);
router.post('/bulk', authorize([USER_ROLES.SUPER_ADMIN]), controller.bulkCreate);
router.get('/', authorize([USER_ROLES.SUPER_ADMIN]), controller.getAll);
router.post('/', authorize([USER_ROLES.SUPER_ADMIN]), controller.create);
router.get('/:id', authorize([USER_ROLES.SUPER_ADMIN]), controller.getById);
router.put('/:id', authorize([USER_ROLES.SUPER_ADMIN]), controller.update);
router.patch('/:id/deactivate', authorize([USER_ROLES.SUPER_ADMIN]), controller.deactivate);
router.delete('/:id', authorize([USER_ROLES.SUPER_ADMIN]), controller.remove);

module.exports = router;
