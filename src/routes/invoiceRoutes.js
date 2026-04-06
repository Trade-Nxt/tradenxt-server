const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { authenticate } = require('../middleware/auth');

// Generate invoice from order
router.post('/generate/:orderId', authenticate, invoiceController.generateInvoice);

// Generate combined invoice from multiple challans (super_admin only)
router.post('/generate-combined', authenticate, invoiceController.generateCombinedInvoice);

// Get all invoices (admin)
router.get('/', authenticate, invoiceController.getAllInvoices);

// Get single invoice
router.get('/:id', authenticate, invoiceController.getInvoiceById);

// Get challans covered by a combined invoice
router.get('/:id/challans', authenticate, invoiceController.getInvoiceChallans);

// Get invoice by order ID
router.get('/order/:orderId', authenticate, invoiceController.getInvoiceByOrderId);

// Get customer invoices
router.get('/customer/:customerId', authenticate, invoiceController.getCustomerInvoices);

// Update invoice status
router.patch('/:id/status', authenticate, invoiceController.updateInvoiceStatus);

module.exports = router;
