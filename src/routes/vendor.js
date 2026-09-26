const express = require('express');
const mongoose = require('mongoose');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const VendorOrder = require('../models/VendorOrder');
const Vendor = require('../models/Vendor');
const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const vendorOrderService = require('../services/vendorOrderService');
const vendorOrderController = require('../controllers/vendorOrderController');
const shipmentController = require('../controllers/shipmentController');
const { upload, uploadToS3 } = require('../services/s3Storage');
const { performThreeWayMatch } = require('../services/threeWayMatchService');

const router = express.Router();

// All routes require vendor authentication
router.use(authenticate);
router.use(authorize([USER_ROLES.VENDOR]));

// ── PURCHASE ORDERS ──────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/purchase-orders
 * List all POs for this vendor (accepted/packing/dispatched/delivered orders)
 */
router.get('/purchase-orders', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const PO_STATUSES = ['accepted', 'packing', 'dispatched', 'delivered'];
    const query = { vendorId, vendorStatus: { $in: PO_STATUSES } };
    if (req.query.status && PO_STATUSES.includes(req.query.status)) {
      query.vendorStatus = req.query.status;
    }

    const vendorOrders = await VendorOrder.find(query)
      .populate('orderId', 'orderNumber')
      .sort({ acceptedAt: -1 })
      .lean();

    const data = vendorOrders.map(vo => ({
      _id:               vo._id,
      poNumber:          vo.vendorOrderNumber.replace(/^VO/, 'PO-'),
      vendorOrderNumber: vo.vendorOrderNumber,
      orderNumber:       vo.orderId?.orderNumber || '—',
      vendorStatus:      vo.vendorStatus,
      totalAmount:       vo.totalAmount,
      itemCount:         vo.items?.length || 0,
      acceptedAt:        vo.acceptedAt,
      expectedDeliveryDate: vo.expectedDeliveryDate,
      deliveryAddress:   vo.deliveryAddress,
    }));

    res.json({ success: true, data, count: data.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/v1/vendor/orders/:id/purchase-order
 */
router.get('/orders/:id/purchase-order', require('../controllers/vendorPurchaseOrderController').getPurchaseOrder);

// ── ORDERS ────────────────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/orders
 */
router.get('/orders', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const filters = {
      status:    req.query.status,
      slaStatus: req.query.slaStatus,
      search:    req.query.search,
      limit:     parseInt(req.query.limit) || 50
    };

    const vendorOrders = await vendorOrderService.getVendorOrders(vendorId, filters);
    res.json({ success: true, data: vendorOrders, count: vendorOrders.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/v1/vendor/orders/:id
 */
router.get('/orders/:id', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const vendorOrder = await VendorOrder.findOne({ _id: req.params.id, vendorId })
      .populate({
        path: 'orderId',
        select: 'orderNumber customerId branchId shippingAddress billingAddress placedBy',
        populate: [
          { path: 'customerId', select: 'companyName contactPerson' },
          { path: 'branchId', select: 'branchName contactPerson' },
          { path: 'placedBy', select: 'firstName lastName phone' }
        ]
      })
      .populate('items.productId', 'name description')
      .populate('items.categoryId', 'name');

    if (!vendorOrder) return res.status(404).json({ success: false, error: 'Vendor order not found' });

    // Backfill empty delivery address from parent order for older records
    const vo = vendorOrder.toObject();
    const parentOrder = vo.orderId;
    if (parentOrder && (!vo.deliveryAddress.addressLine1 || !vo.deliveryAddress.branchName)) {
      const shipAddr = parentOrder.shippingAddress?.addressLine1 ? parentOrder.shippingAddress : parentOrder.billingAddress;
      if (shipAddr && !vo.deliveryAddress.addressLine1) {
        vo.deliveryAddress.addressLine1 = shipAddr.addressLine1 || '';
        vo.deliveryAddress.addressLine2 = shipAddr.addressLine2 || '';
        vo.deliveryAddress.city = shipAddr.city || '';
        vo.deliveryAddress.state = shipAddr.state || '';
        vo.deliveryAddress.pincode = shipAddr.pincode || '';
        vo.deliveryAddress.country = shipAddr.country || 'India';
      }
      if (!vo.deliveryAddress.branchName) {
        vo.deliveryAddress.branchName = parentOrder.branchId?.branchName || parentOrder.customerId?.companyName || 'Headquarters';
      }
      if (!vo.deliveryAddress.contactPerson && parentOrder.placedBy) {
        vo.deliveryAddress.contactPerson = `${parentOrder.placedBy.firstName || ''} ${parentOrder.placedBy.lastName || ''}`.trim();
        vo.deliveryAddress.contactPhone = vo.deliveryAddress.contactPhone || parentOrder.placedBy.phone || '';
      }
    }

    res.json({ success: true, data: vo });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/acknowledge
 */
router.post('/orders/:id/acknowledge', async (req, res) => {
  try {
    const vendorOrder = await vendorOrderService.acknowledgeOrder(req.params.id, req.user.vendorId);
    res.json({ success: true, message: 'Order acknowledged successfully', data: vendorOrder });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/accept
 */
router.post('/orders/:id/accept', async (req, res) => {
  try {
    const { expectedDeliveryDate, notes } = req.body;
    if (!expectedDeliveryDate) return res.status(400).json({ success: false, error: 'Expected delivery date is required' });

    const vendorOrder = await vendorOrderService.acceptOrder(req.params.id, req.user.vendorId, expectedDeliveryDate, notes);
    res.json({ success: true, message: 'Order accepted successfully', data: vendorOrder });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/reject
 */
router.post('/orders/:id/reject', async (req, res) => {
  try {
    const { reason, details } = req.body;
    if (!reason) return res.status(400).json({ success: false, error: 'Rejection reason is required' });

    const vendorOrder = await vendorOrderService.rejectOrder(req.params.id, req.user.vendorId, reason, details);
    res.json({ success: true, message: 'Order rejected successfully', data: vendorOrder });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/v1/vendor/orders/:id/status
 */
router.put('/orders/:id/status', async (req, res) => {
  try {
    const { status, notes } = req.body;
    if (!status) return res.status(400).json({ success: false, error: 'Status is required' });

    const vendorOrder = await vendorOrderService.updateStatus(req.params.id, req.user.vendorId, status, notes, req.user._id);
    res.json({ success: true, message: 'Order status updated successfully', data: vendorOrder });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/delivery-proof
 * Upload delivery proof (POD) — stored in VendorOrder.documents
 */
router.post('/orders/:id/delivery-proof', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
    const vendorId = req.user.vendorId;

    const vendorOrder = await VendorOrder.findOne({ _id: req.params.id, vendorId });
    if (!vendorOrder) return res.status(404).json({ success: false, error: 'Vendor order not found' });

    const fileUrl = await uploadToS3(req.file, 'vendor-order-documents');
    vendorOrder.documents.push({
      type: 'pod',
      fileName: req.file.originalname,
      filePath: typeof fileUrl === 'string' ? fileUrl : fileUrl.url,
      uploadedBy: req.user._id,
      uploadedAt: new Date()
    });
    await vendorOrder.save();

    res.json({ success: true, message: 'Delivery proof uploaded successfully', data: vendorOrder });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/v1/vendor/orders/:id/documents
 */
router.post('/orders/:id/documents', upload.single('document'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
    const { type } = req.body;
    if (!type) return res.status(400).json({ success: false, error: 'Document type is required' });

    const fileUrl = await uploadToS3(req.file, 'vendor-order-documents');
    const documentData = {
      type,
      fileName: req.file.originalname,
      filePath: typeof fileUrl === 'string' ? fileUrl : fileUrl.url,
      uploadedBy: req.user._id,
      uploadedAt: new Date()
    };

    const vendorOrder = await vendorOrderService.uploadDocument(req.params.id, req.user.vendorId, documentData);
    res.json({ success: true, message: 'Document uploaded successfully', data: vendorOrder });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── PROFILE ───────────────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/profile
 */
router.get('/profile', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const VendorMapping = require('../models/VendorMapping');

    const [vendor, mapping] = await Promise.all([
      Vendor.findById(vendorId).populate('categories', 'name level1MainCategory level2SubCategory level3ProductType'),
      VendorMapping.findOne({ vendorId }).populate('categories.categoryId', 'name level1MainCategory level2SubCategory level3ProductType'),
    ]);
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });

    res.json({ success: true, data: { ...vendor.toObject(), mapping: mapping || null } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/v1/vendor/profile
 */
router.patch('/profile', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const allowed = ['contactPerson', 'secondaryContact', 'warehouseAddress'];
    const updates = {};
    allowed.forEach(key => { if (req.body[key] !== undefined) updates[key] = req.body[key]; });

    const vendor = await Vendor.findByIdAndUpdate(vendorId, { $set: updates }, { new: true, runValidators: true })
      .populate('categories', 'name description');

    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });
    res.json({ success: true, data: vendor });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── DASHBOARD STATS ───────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/dashboard-stats
 */
router.get('/dashboard-stats', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const stats = await VendorOrder.aggregate([
      { $match: { vendorId: new mongoose.Types.ObjectId(String(vendorId)) } },
      {
        $facet: {
          statusCounts: [{ $group: { _id: '$vendorStatus', count: { $sum: 1 } } }],
          slaCounts:    [{ $group: { _id: '$slaStatus',    count: { $sum: 1 } } }],
          totalAmount:  [{ $group: { _id: null, total: { $sum: '$totalAmount' } } }]
        }
      }
    ]);

    const vendor = await Vendor.findById(vendorId).select('performance companyName vendorCode');
    res.json({ success: true, data: { orderStats: stats[0], performance: vendor?.performance || {}, vendor } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── PERFORMANCE ───────────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/performance  (used by PerformancePage)
 * GET /api/v1/vendor/performance-metrics (alias used by orderService)
 */
router.get('/performance', vendorOrderController.getVendorPerformance);
router.get('/performance-metrics', vendorOrderController.getVendorPerformance);

// ── INVOICES ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/vendor/orders/:id/invoice
 * Vendor creates an invoice for a delivered order — visible in dashboard
 */
router.post('/orders/:id/invoice', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found' });

    const vendorOrder = await VendorOrder.findOne({ _id: req.params.id, vendorId })
      .populate('orderId', 'orderNumber customerId branchId');
    if (!vendorOrder) return res.status(404).json({ success: false, error: 'Vendor order not found' });

    if (!['dispatched', 'delivered'].includes(vendorOrder.vendorStatus)) {
      return res.status(400).json({ success: false, error: 'Invoice can only be created for dispatched or delivered orders' });
    }

    // Check if vendor invoice already exists for this vendor order
    const existing = await Invoice.findOne({ vendorOrderId: vendorOrder._id, isVendorInvoice: true });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Invoice already exists for this order', invoiceId: existing._id });
    }

    const { paymentTerms = 'Net 30', notes = '' } = req.body;
    const days = paymentTerms === 'Immediate' ? 0 : (parseInt(paymentTerms.split(' ')[1]) || 30);
    const invoiceDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + days);

    const items = vendorOrder.items.map(item => {
      const gstRate = item.gstRate ?? 18;
      const taxableAmount = item.unitPrice * item.quantity;
      const gstAmount = parseFloat((taxableAmount * gstRate / 100).toFixed(2));
      return {
        name:          item.productName || 'Item',
        sku:           item.sku         || item.hsnCode || '',
        quantity:      item.quantity,
        unitPrice:     item.unitPrice,
        discountAmount: 0,
        taxableAmount,
        gstRate,
        gstAmount,
        totalAmount:   item.totalPrice || (item.unitPrice * item.quantity)
      };
    });

    const subtotal   = items.reduce((s, i) => s + (i.unitPrice * i.quantity), 0);
    const gstTotal   = parseFloat(items.reduce((s, i) => s + i.gstAmount, 0).toFixed(2));
    const grandTotal = parseFloat((subtotal + gstTotal).toFixed(2));

    // Fetch billing address from the parent order (snapshotted from customer onboarding)
    const parentOrder = await Order.findById(vendorOrder.orderId?._id || vendorOrder.orderId)
      .select('billingAddress branchGstin gstTradeName');

    const billingAddress = parentOrder?.billingAddress ? {
      branchName:   '',
      addressLine1: parentOrder.billingAddress.addressLine1 || '',
      addressLine2: parentOrder.billingAddress.addressLine2 || '',
      city:         parentOrder.billingAddress.city         || '',
      state:        parentOrder.billingAddress.state        || '',
      pincode:      parentOrder.billingAddress.pincode      || '',
      country:      parentOrder.billingAddress.country      || 'India',
      gstin:        parentOrder.branchGstin    || '',
      gstTradeName: parentOrder.gstTradeName   || ''
    } : undefined;

    const invoice = await Invoice.create({
      vendorOrderId:   vendorOrder._id,
      vendorId,
      isVendorInvoice: true,
      orderId:         vendorOrder.orderId?._id || null,
      customerId:      vendorOrder.orderId?.customerId || null,
      branchId:        vendorOrder.orderId?.branchId   || null,
      billingAddress,
      invoiceDate,
      dueDate,
      amount:          grandTotal,
      paymentTerms,
      notes,
      generatedBy:     req.user._id,
      status:          'sent',
      items,
      totals: { subtotal, totalDiscount: 0, taxableAmount: subtotal, gstTotal, grandTotal }
    });

    // Auto-trigger 3-way match after invoice creation (fire-and-forget)
    performThreeWayMatch(invoice._id).catch(err =>
      console.error(`[3WM] Auto-match failed for invoice ${invoice._id}:`, err.message)
    );

    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/v1/vendor/invoices
 */
router.get('/invoices', vendorOrderController.getVendorInvoices);

/**
 * GET /api/v1/vendor/invoices/:id
 */
router.get('/invoices/:id', async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('orderId', 'orderNumber')
      .populate('vendorOrderId', 'vendorOrderNumber')
      .populate('customerId', 'companyName');

    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });

    // Shape vendorOrderId to match frontend expectation
    const plain = invoice.toObject();
    if (plain.vendorOrderId && typeof plain.vendorOrderId === 'object' && plain.vendorOrderId.vendorOrderNumber) {
      // already populated — keep as-is
    } else {
      plain.vendorOrderId = { vendorOrderNumber: 'N/A', _id: plain.vendorOrderId || null };
    }
    res.json({ success: true, data: plain });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/v1/vendor/payments
 * Same data as invoices but shaped for the payments view
 */
router.get('/payments', async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor ID not found in user profile' });

    const vendorOrders = await VendorOrder.find({ vendorId }).select('orderId vendorOrderNumber').lean();
    const orderIds = vendorOrders.map(vo => vo.orderId);

    const query = { orderId: { $in: orderIds } };
    if (req.query.status) query.status = req.query.status;

    const invoices = await Invoice.find(query)
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .lean();

    const data = invoices.map(inv => {
      const vo = vendorOrders.find(v => v.orderId?.toString() === inv.orderId?._id?.toString());
      return {
        _id:               inv._id,
        invoiceNumber:     inv.invoiceNumber,
        vendorOrderNumber: vo?.vendorOrderNumber || '—',
        orderNumber:       inv.orderId?.orderNumber || '—',
        amount:            inv.totals?.subtotal    ?? inv.amount ?? 0,
        gstTotal:          inv.totals?.gstTotal    ?? 0,
        grandTotal:        inv.totals?.grandTotal  ?? inv.amount ?? 0,
        status:            inv.status,
        invoiceDate:       inv.invoiceDate,
        dueDate:           inv.dueDate,
        paidAt:            inv.paidAt || null,
        paymentTerms:      inv.paymentTerms || 'Net 30',
      };
    });

    res.json({ success: true, data, count: data.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── SHIPMENTS ─────────────────────────────────────────────────────────

/**
 * GET /api/v1/vendor/shipments
 */
router.get('/shipments', shipmentController.getVendorShipments);

/**
 * GET /api/v1/vendor/shipments/track/:trackingNumber  — must be before /:id
 */
router.get('/shipments/track/:trackingNumber', shipmentController.getShipmentByTracking);

/**
 * GET /api/v1/vendor/shipments/:id
 */
router.get('/shipments/:id', shipmentController.getShipment);

module.exports = router;
