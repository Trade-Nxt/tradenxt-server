const express = require('express');
const {
  createShipment,
  getShipment,
  getVendorShipments,
  updateShipmentStatus,
  addTrackingUpdate,
  markDelivered,
  markDeliveryFailed,
  getShipmentByTracking,
  getShipmentStats
} = require('../controllers/shipmentController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// Public route - tracking
router.get('/track/:trackingNumber', getShipmentByTracking);

// All other routes require authentication
router.use(authenticate);

// Vendor and Admin routes
router.get('/', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getVendorShipments);
router.get('/stats', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN]), getShipmentStats);
router.get('/:id', authorize([USER_ROLES.VENDOR, USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), getShipment);

// Vendor-only routes
router.post('/', authorize([USER_ROLES.VENDOR]), createShipment);
router.put('/:id/status', authorize([USER_ROLES.VENDOR]), updateShipmentStatus);
router.post('/:id/tracking', authorize([USER_ROLES.VENDOR]), addTrackingUpdate);
router.post('/:id/deliver', authorize([USER_ROLES.VENDOR]), upload.fields([
  { name: 'receiverSignature', maxCount: 1 },
  { name: 'deliveryPhoto', maxCount: 1 }
]), markDelivered);
router.post('/:id/failed', authorize([USER_ROLES.VENDOR]), markDeliveryFailed);

module.exports = router;
