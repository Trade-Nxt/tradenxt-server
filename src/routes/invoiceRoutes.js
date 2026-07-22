const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { authenticate } = require('../middleware/auth');
const Invoice = require('../models/Invoice');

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
    const { performThreeWayMatch } = require('../services/threeWayMatchService');
    const result = await performThreeWayMatch(req.params.id);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

module.exports = router;
