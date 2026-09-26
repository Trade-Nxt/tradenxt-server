const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { authenticate } = require('../middleware/auth');
const Invoice = require('../models/Invoice');
const { performThreeWayMatch } = require('../services/threeWayMatchService');

// Generate invoice from order
router.post('/generate/:orderId', authenticate, invoiceController.generateInvoice);

// Generate combined invoice from multiple challans (super_admin only)
router.post('/generate-combined', authenticate, invoiceController.generateCombinedInvoice);

// Trigger consolidated NET invoice generation manually (super_admin only)
router.post('/trigger-consolidated', authenticate, invoiceController.triggerConsolidatedInvoicing);

// Get all invoices (admin)
router.get('/', authenticate, invoiceController.getAllInvoices);

// Specific named paths MUST come before /:id to avoid Express matching them as an id

// Get consolidated invoices
router.get('/consolidated', authenticate, invoiceController.getConsolidatedInvoices);

// Get invoice by order ID
router.get('/order/:orderId', authenticate, invoiceController.getInvoiceByOrderId);

// Get customer invoices
router.get('/customer/:customerId', authenticate, invoiceController.getCustomerInvoices);

// Get challans covered by a combined invoice
router.get('/:id/challans', authenticate, invoiceController.getInvoiceChallans);

// Get orders covered by a consolidated invoice
router.get('/:id/orders', authenticate, invoiceController.getConsolidatedOrders);

// Get 3-way match result for an invoice
router.get('/:id/three-way-match', authenticate, async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id).select('threeWayMatch invoiceNumber');
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });
    res.json({ success: true, data: { invoiceNumber: invoice.invoiceNumber, ...invoice.threeWayMatch?.toObject() } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single invoice — wildcard /:id must be last among GET routes
router.get('/:id', authenticate, invoiceController.getInvoiceById);

// Update invoice status
router.patch('/:id/status', authenticate, invoiceController.updateInvoiceStatus);

// 3-Way Match: Order vs Challan vs Invoice
router.post('/:id/three-way-match', authenticate, async (req, res) => {
  try {
    const result = await performThreeWayMatch(req.params.id);
    res.json({ success: true, data: result });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ success: false, error: error.message });
  }
});

// 3-Way Match Review: approve / reject / override a pending_review invoice
const { authorize } = require('../middleware/auth');
router.post('/:id/three-way-match/review', authenticate, authorize(['super_admin', 'central_admin']), async (req, res) => {
  try {
    const { action, overrideReason } = req.body;

    if (!['approve', 'reject', 'override'].includes(action)) {
      return res.status(400).json({ success: false, error: 'action must be approve, reject, or override' });
    }
    if (action === 'override' && !overrideReason?.trim()) {
      return res.status(400).json({ success: false, error: 'overrideReason is required for override action' });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });
    if (invoice.threeWayMatch?.status !== 'pending_review') {
      return res.status(409).json({ success: false, error: `Invoice is not pending review (current status: ${invoice.threeWayMatch?.status || 'none'})` });
    }

    const newStatus = action === 'reject' ? 'rejected' : 'approved';

    invoice.threeWayMatch.status        = newStatus;
    invoice.threeWayMatch.reviewedBy    = req.user._id;
    invoice.threeWayMatch.reviewedAt    = new Date();
    invoice.threeWayMatch.reviewAction  = action;
    invoice.threeWayMatch.overrideReason = overrideReason?.trim() || null;

    invoice.threeWayMatch.auditLog.push({
      action:          `review_${action}`,
      performedBy:     req.user._id,
      performedAt:     new Date(),
      reason:          overrideReason?.trim() || `Invoice ${action}d by ${req.user.userType || req.user.role}`,
      correctedFields: null
    });

    invoice.markModified('threeWayMatch');
    await invoice.save();

    res.json({
      success: true,
      data: {
        invoiceId:     invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        status:        newStatus,
        reviewAction:  action,
        reviewedBy:    req.user._id,
        reviewedAt:    invoice.threeWayMatch.reviewedAt
      }
    });
  } catch (error) {
    res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

module.exports = router;
