const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const vendorController = require('../controllers/vendorController');

// All vendor routes require authentication
router.use(authenticate);

// Dashboard
router.get('/dashboard-stats', vendorController.getDashboardStats);

// Profile
router.get('/profile', vendorController.getProfile);

// Performance
router.get('/performance-metrics', vendorController.getPerformanceMetrics);

// Orders
router.get('/orders', vendorController.getOrders);
router.get('/orders/:id', vendorController.getOrderById);
router.post('/orders/:id/acknowledge', vendorController.acknowledgeOrder);
router.post('/orders/:id/accept', vendorController.acceptOrder);
router.post('/orders/:id/reject', vendorController.rejectOrder);
router.put('/orders/:id/status', vendorController.updateOrderStatus);
router.post('/orders/:id/documents', vendorController.uploadDocument);

// Invoices
router.get('/invoices', vendorController.getInvoices);
router.get('/invoices/:id', vendorController.getInvoiceById);

// Shipments
router.get('/shipments', vendorController.getShipments);
router.get('/shipments/:id', vendorController.getShipmentById);
router.get('/shipments/track/:trackingNumber', vendorController.trackShipment);

module.exports = router;
