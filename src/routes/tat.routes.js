const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  adminGetAllTAT,
  adminCreateTAT,
  adminUpdateTAT,
  adminDeactivateTAT,
  adminGetTATRequests,
  adminReviewTATRequest,
  vendorGetMyTAT,
  vendorGetMyTATRequests,
  vendorSubmitTATRequest
} = require('../controllers/tat.controller');

// All routes require authentication
router.use(authenticate);

// ── Admin routes ──────────────────────────────────────────────────
// Note: /tat/admin/requests must be declared before /tat/admin/:id
// to avoid Express matching "requests" as an :id param
router.get('/tat/admin/requests', authorize([USER_ROLES.SUPER_ADMIN]), adminGetTATRequests);
router.put('/tat/admin/requests/:requestId/review', authorize([USER_ROLES.SUPER_ADMIN]), adminReviewTATRequest);
router.get('/tat/admin', authorize([USER_ROLES.SUPER_ADMIN]), adminGetAllTAT);
router.post('/tat/admin', authorize([USER_ROLES.SUPER_ADMIN]), adminCreateTAT);
router.put('/tat/admin/:id', authorize([USER_ROLES.SUPER_ADMIN]), adminUpdateTAT);
router.delete('/tat/admin/:id', authorize([USER_ROLES.SUPER_ADMIN]), adminDeactivateTAT);

// ── Vendor routes ─────────────────────────────────────────────────
router.get('/tat/vendor/my-tat', authorize([USER_ROLES.VENDOR]), vendorGetMyTAT);
router.get('/tat/vendor/requests', authorize([USER_ROLES.VENDOR]), vendorGetMyTATRequests);
router.post('/tat/vendor/requests', authorize([USER_ROLES.VENDOR]), vendorSubmitTATRequest);

module.exports = router;
