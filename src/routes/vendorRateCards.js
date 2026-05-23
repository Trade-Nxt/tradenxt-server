const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const controller = require('../controllers/vendorRateCardController');

const router = express.Router();
router.use(authenticate);

// ── Vendor routes ────────────────────────────────────────────────
router.get('/my-rate-cards', authorize([USER_ROLES.VENDOR]), controller.getMyRateCards);
router.post('/vendor-create', authorize([USER_ROLES.VENDOR]), controller.vendorCreate);
router.put('/vendor-update/:id', authorize([USER_ROLES.VENDOR]), controller.vendorUpdate);
router.delete('/vendor-delete/:id', authorize([USER_ROLES.VENDOR]), controller.vendorRemove);
router.patch('/vendor-deactivate/:id', authorize([USER_ROLES.VENDOR]), controller.deactivate);

// ── Approval routes (central_admin for BYV, super_admin always) ──
router.get('/pending-approvals', authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), controller.getPendingApprovals);
router.patch('/:id/approve', authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), controller.approve);
router.patch('/:id/reject', authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), controller.reject);

// ── Super admin routes ───────────────────────────────────────────
router.use(authorize([USER_ROLES.SUPER_ADMIN]));
router.get('/stats', controller.getStats);
router.get('/price-lookup', controller.priceLookup);
router.post('/bulk', controller.bulkCreate);
router.get('/', controller.getAll);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.put('/:id', controller.update);
router.patch('/:id/deactivate', controller.deactivate);
router.delete('/:id', controller.remove);

module.exports = router;
