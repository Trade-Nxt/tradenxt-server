const express = require('express');
const mongoose = require('mongoose');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');
const vendorOrderService = require('../services/vendorOrderService');
const { upload } = require('../services/fileUpload');
const { uploadToAzure } = require('../services/fileUpload');

const router = express.Router();

// All routes require vendor authentication
router.use(authenticate);
router.use(authorize([USER_ROLES.VENDOR]));

/**
 * GET /api/v1/vendor/orders - Get my orders
 */
router.get('/orders', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const filters = {
      status: req.query.status,
      slaStatus: req.query.slaStatus,
      search: req.query.search,
      limit: parseInt(req.query.limit) || 50
    };
    
    const vendorOrders = await vendorOrderService.getVendorOrders(vendorId, filters);
    
    res.json({
      success: true,
      data: vendorOrders,
      count: vendorOrders.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/vendor/orders/:id - Get order details
 */
router.get('/orders/:id', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    const vendorOrder = await VendorOrder.findOne({
      _id: req.params.id,
      vendorId: vendorId
    })
      .populate('orderId', 'orderNumber customerId branchId')
      .populate('items.productId', 'name description')
      .populate('items.categoryId', 'name');
    
    if (!vendorOrder) {
      return res.status(404).json({
        success: false,
        error: 'Vendor order not found'
      });
    }
    
    res.json({
      success: true,
      data: vendorOrder
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/acknowledge - Acknowledge order
 */
router.post('/orders/:id/acknowledge', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const vendorOrder = await vendorOrderService.acknowledgeOrder(req.params.id, vendorId);
    
    res.json({
      success: true,
      message: 'Order acknowledged successfully',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/accept - Accept order
 */
router.post('/orders/:id/accept', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { expectedDeliveryDate, notes } = req.body;
    
    if (!expectedDeliveryDate) {
      return res.status(400).json({
        success: false,
        error: 'Expected delivery date is required'
      });
    }
    
    const vendorOrder = await vendorOrderService.acceptOrder(
      req.params.id,
      vendorId,
      expectedDeliveryDate,
      notes
    );
    
    res.json({
      success: true,
      message: 'Order accepted successfully',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/reject - Reject order
 */
router.post('/orders/:id/reject', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { reason, details } = req.body;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Rejection reason is required'
      });
    }
    
    const vendorOrder = await vendorOrderService.rejectOrder(
      req.params.id,
      vendorId,
      reason,
      details
    );
    
    res.json({
      success: true,
      message: 'Order rejected successfully',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/v1/vendor/orders/:id/status - Update order status
 */
router.put('/orders/:id/status', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { status, notes } = req.body;
    
    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'Status is required'
      });
    }
    
    const vendorOrder = await vendorOrderService.updateStatus(
      req.params.id,
      vendorId,
      status,
      notes,
      req.user._id
    );
    
    res.json({
      success: true,
      message: 'Order status updated successfully',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/documents - Upload documents
 */
router.post('/orders/:id/documents', upload.single('document'), async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      });
    }
    
    const { type } = req.body;
    
    if (!type) {
      return res.status(400).json({
        success: false,
        error: 'Document type is required'
      });
    }
    
    // Upload to Azure Blob Storage
    const fileUrl = await uploadToAzure(req.file, 'vendor-order-documents');
    
    const documentData = {
      type,
      fileName: req.file.originalname,
      filePath: typeof fileUrl === 'string' ? fileUrl : fileUrl.url,
      uploadedBy: req.user._id,
      uploadedAt: new Date()
    };
    
    const vendorOrder = await vendorOrderService.uploadDocument(
      req.params.id,
      vendorId,
      documentData
    );
    
    res.json({
      success: true,
      message: 'Document uploaded successfully',
      data: vendorOrder
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/vendor/profile - Get my profile
 */
router.get('/profile', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const vendor = await Vendor.findById(vendorId)
      .populate('categories', 'name description');
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    res.json({
      success: true,
      data: vendor
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/vendor/performance - Get my performance metrics
 */
router.get('/performance', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const vendor = await Vendor.findById(vendorId).select('performance');
    
    if (!vendor) {
      return res.status(404).json({
        success: false,
        error: 'Vendor not found'
      });
    }
    
    // Get additional metrics from vendor orders
    const orderStats = await VendorOrder.aggregate([
      { $match: { vendorId: mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          avgAcknowledgmentTime: { $avg: '$performanceMetrics.acknowledgmentTime' },
          avgAcceptanceTime: { $avg: '$performanceMetrics.acceptanceTime' },
          avgFulfillmentTime: { $avg: '$performanceMetrics.fulfillmentTime' },
          onTimeDeliveries: {
            $sum: { $cond: ['$performanceMetrics.onTimeDelivery', 1, 0] }
          }
        }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        performance: vendor.performance,
        detailedMetrics: orderStats[0] || {}
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/vendor/dashboard-stats - Get dashboard statistics
 */
router.get('/dashboard-stats', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const stats = await VendorOrder.aggregate([
      { $match: { vendorId: mongoose.Types.ObjectId(vendorId) } },
      {
        $facet: {
          statusCounts: [
            {
              $group: {
                _id: '$vendorStatus',
                count: { $sum: 1 }
              }
            }
          ],
          slaCounts: [
            {
              $group: {
                _id: '$slaStatus',
                count: { $sum: 1 }
              }
            }
          ],
          totalAmount: [
            {
              $group: {
                _id: null,
                total: { $sum: '$totalAmount' }
              }
            }
          ]
        }
      }
    ]);
    
    const vendor = await Vendor.findById(vendorId).select('performance');
    
    res.json({
      success: true,
      data: {
        orderStats: stats[0],
        performance: vendor?.performance || {}
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;

/**
 * GET /api/v1/vendor/invoices - Get my invoices
 */
const vendorOrderController = require('../controllers/vendorOrderController');
router.get('/invoices', vendorOrderController.getVendorInvoices);

/**
 * GET /api/v1/vendor/performance-metrics - Get detailed performance metrics
 */
router.get('/performance-metrics', vendorOrderController.getVendorPerformance);

/**
 * GET /api/v1/vendor/shipments - Get my shipments
 */
const shipmentController = require('../controllers/shipmentController');
router.get('/shipments', shipmentController.getVendorShipments);

/**
 * GET /api/v1/vendor/shipments/:id - Get shipment details
 */
router.get('/shipments/:id', shipmentController.getShipment);

module.exports = router;
