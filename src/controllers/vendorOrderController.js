const mongoose = require('mongoose');
const vendorOrderService = require('../services/vendorOrderService');
const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');
const { uploadToS3 } = require('../services/s3Storage');

/**
 * Get vendor orders (filtered by vendor)
 */
exports.getVendorOrders = async (req, res) => {
  try {
    const isVendor = req.user.role === 'vendor' || req.user.userType === 'vendor';
    const vendorId = isVendor
      ? req.user.vendorId
      : (req.user.role === 'super_admin' ? req.query.vendorId : null);
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID is required'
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
};

/**
 * Get vendor order details
 */
exports.getVendorOrder = async (req, res) => {
  try {
    const vendorOrder = await VendorOrder.findById(req.params.id)
      .populate('orderId', 'orderNumber customerId branchId')
      .populate('vendorId', 'companyName vendorCode contactPerson')
      .populate('items.productId', 'name description')
      .populate('items.categoryId', 'name');
    
    if (!vendorOrder) {
      return res.status(404).json({
        success: false,
        error: 'Vendor order not found'
      });
    }
    
    // Check access if user is vendor
    if (req.user.role === 'vendor' && vendorOrder.vendorId._id.toString() !== req.user.vendorId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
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
};

/**
 * Acknowledge order
 */
exports.acknowledgeOrder = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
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
};

/**
 * Accept order
 */
exports.acceptOrder = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { expectedDeliveryDate, notes } = req.body;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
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
};

/**
 * Reject order
 */
exports.rejectOrder = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { reason, details } = req.body;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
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
};

/**
 * Update order status
 */
exports.updateOrderStatus = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { status, notes } = req.body;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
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
};

/**
 * Upload documents
 */
exports.uploadDocument = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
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
    
    // Upload to S3
    const fileUrl = await uploadToS3(req.file, 'vendor-order-documents');
    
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
};

/**
 * Get order timeline
 */
exports.getOrderTimeline = async (req, res) => {
  try {
    const vendorOrder = await VendorOrder.findById(req.params.id)
      .select('timeline vendorOrderNumber')
      .populate('timeline.updatedBy', 'firstName lastName email');
    
    if (!vendorOrder) {
      return res.status(404).json({
        success: false,
        error: 'Vendor order not found'
      });
    }
    
    // Check access if user is vendor
    if (req.user.role === 'vendor' && vendorOrder.vendorId.toString() !== req.user.vendorId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }
    
    res.json({
      success: true,
      data: {
        vendorOrderNumber: vendorOrder.vendorOrderNumber,
        timeline: vendorOrder.timeline
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Mark as dispatched
 */
exports.markDispatched = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { notes } = req.body;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const vendorOrder = await vendorOrderService.updateStatus(
      req.params.id,
      vendorId,
      'dispatched',
      notes,
      req.user._id
    );
    
    res.json({
      success: true,
      message: 'Order marked as dispatched',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Mark as delivered
 */
exports.markDelivered = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const { notes } = req.body;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    const vendorOrder = await vendorOrderService.updateStatus(
      req.params.id,
      vendorId,
      'delivered',
      notes,
      req.user._id
    );
    
    res.json({
      success: true,
      message: 'Order marked as delivered',
      data: vendorOrder
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get vendor order statistics
 */
exports.getVendorOrderStats = async (req, res) => {
  try {
    const isVendor = req.user.role === 'vendor' || req.user.userType === 'vendor';
    const vendorId = isVendor
      ? req.user.vendorId
      : (req.user.role === 'super_admin' ? req.query.vendorId : null);
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID is required'
      });
    }
    
    const stats = await VendorOrder.aggregate([
      { $match: { vendorId: new mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: '$vendorStatus',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);
    
    const slaStats = await VendorOrder.aggregate([
      { $match: { vendorId: new mongoose.Types.ObjectId(vendorId) } },
      {
        $group: {
          _id: '$slaStatus',
          count: { $sum: 1 }
        }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        statusStats: stats,
        slaStats: slaStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get vendor invoices
 */
exports.getVendorInvoices = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;

    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }

    const Invoice = require('../models/Invoice');

    // Get all vendor orders for this vendor (for vendorOrderNumber mapping)
    const vendorOrders = await VendorOrder.find({ vendorId })
      .select('orderId vendorOrderNumber')
      .lean();

    // Only show vendor-created invoices — never expose client-side invoices
    const query = { vendorId: new mongoose.Types.ObjectId(String(vendorId)), isVendorInvoice: true };

    if (req.query.status) {
      query.status = req.query.status;
    }

    // Get invoices
    const invoices = await Invoice.find(query)
      .populate('orderId', 'orderNumber')
      .populate('customerId', 'companyName')
      .sort({ createdAt: -1 })
      .lean();

    // Map invoices to include vendor order number
    // For vendor-created invoices, vendorOrderId is already stored on the invoice itself
    const voById = {};
    vendorOrders.forEach(vo => { voById[vo._id.toString()] = vo; });

    const invoicesWithVendorOrder = invoices.map((invoice) => {
      // Prefer the directly stored vendorOrderId, fall back to orderId match
      const directVO = invoice.vendorOrderId ? voById[invoice.vendorOrderId.toString()] : null;
      const matchedVO = directVO || vendorOrders.find(
        v => v.orderId?.toString() === invoice.orderId?._id?.toString()
      );

      return {
        ...invoice,
        vendorOrderId: {
          vendorOrderNumber: matchedVO?.vendorOrderNumber || 'N/A',
          _id: matchedVO?._id || invoice.vendorOrderId
        },
        isVendorInvoice: invoice.isVendorInvoice || false
      };
    });

    res.json({
      success: true,
      data: invoicesWithVendorOrder,
      count: invoicesWithVendorOrder.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

/**
 * Get vendor performance metrics
 */
exports.getVendorPerformance = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    
    if (!vendorId) {
      return res.status(400).json({
        success: false,
        error: 'Vendor ID not found in user profile'
      });
    }
    
    // Get all vendor orders
    const [allOrders, vendor] = await Promise.all([
      VendorOrder.find({ vendorId }).lean(),
      Vendor.findById(vendorId).select('performance').lean()
    ]);
    
    // Calculate metrics
    const totalOrders = allOrders.length;
    const completedOrders = allOrders.filter(o => o.vendorStatus === 'delivered').length;
    const cancelledOrders = allOrders.filter(o => o.vendorStatus === 'cancelled').length;
    const onTimeDeliveries = allOrders.filter(o => 
      o.vendorStatus === 'delivered' && o.slaStatus === 'on_time'
    ).length;
    
    const onTimeDeliveryRate = completedOrders > 0 
      ? (onTimeDeliveries / completedOrders) * 100 
      : 0;
    
    // Calculate average times
    const acknowledgedOrders = allOrders.filter(o => o.acknowledgedAt);
    const avgAcknowledgmentTime = acknowledgedOrders.length > 0
      ? acknowledgedOrders.reduce((sum, o) => 
          sum + (new Date(o.acknowledgedAt) - new Date(o.assignedAt)) / 60000, 0
        ) / acknowledgedOrders.length
      : 0;
    
    const acceptedOrders = allOrders.filter(o => o.acceptedAt && o.acknowledgedAt);
    const avgAcceptanceTime = acceptedOrders.length > 0
      ? acceptedOrders.reduce((sum, o) => 
          sum + (new Date(o.acceptedAt) - new Date(o.acknowledgedAt)) / 60000, 0
        ) / acceptedOrders.length
      : 0;
    
    const deliveredOrders = allOrders.filter(o => o.actualDeliveryDate && o.acceptedAt);
    const avgFulfillmentTime = deliveredOrders.length > 0
      ? deliveredOrders.reduce((sum, o) => 
          sum + (new Date(o.actualDeliveryDate) - new Date(o.acceptedAt)) / 86400000, 0
        ) / deliveredOrders.length
      : 0;
    
    const averageRating = vendor.performance?.averageRating || 0;
    
    res.json({
      success: true,
      data: {
        performance: {
          totalOrders,
          completedOrders,
          cancelledOrders,
          averageRating,
          onTimeDeliveryRate: parseFloat(onTimeDeliveryRate.toFixed(2))
        },
        detailedMetrics: {
          totalOrders,
          avgAcknowledgmentTime: Math.round(avgAcknowledgmentTime),
          avgAcceptanceTime: Math.round(avgAcceptanceTime),
          avgFulfillmentTime: parseFloat(avgFulfillmentTime.toFixed(2)),
          onTimeDeliveries
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
