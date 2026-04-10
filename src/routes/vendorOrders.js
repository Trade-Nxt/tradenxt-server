const express = require('express');
const {
  getVendorOrders,
  getVendorOrder,
  acknowledgeOrder,
  acceptOrder,
  rejectOrder,
  updateOrderStatus,
  uploadDocument,
  getOrderTimeline,
  markDispatched,
  markDelivered,
  getVendorOrderStats
} = require('../controllers/vendorOrderController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Vendor and Admin routes
router.get('/', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getVendorOrders);
router.get('/stats', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN]), getVendorOrderStats);
router.get('/:id', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getVendorOrder);
router.get('/:id/timeline', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getOrderTimeline);

// Vendor-only routes
router.post('/:id/acknowledge', authorize([USER_ROLES.VENDOR]), acknowledgeOrder);
router.post('/:id/accept', authorize([USER_ROLES.VENDOR]), acceptOrder);
router.post('/:id/reject', authorize([USER_ROLES.VENDOR]), rejectOrder);
router.put('/:id/status', authorize([USER_ROLES.VENDOR]), updateOrderStatus);
router.post('/:id/documents', authorize([USER_ROLES.VENDOR]), upload.single('document'), uploadDocument);
router.post('/:id/dispatch', authorize([USER_ROLES.VENDOR]), markDispatched);
router.post('/:id/deliver', authorize([USER_ROLES.VENDOR]), markDelivered);

module.exports = router;
