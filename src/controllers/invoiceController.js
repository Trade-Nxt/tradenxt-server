const Invoice = require('../models/Invoice');
const Order = require('../models/Order');

// Generate invoice from approved order
exports.generateInvoice = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { paymentTerms = 'Net 30', notes = '' } = req.body;

    const order = await Order.findById(orderId).populate('items.productId');
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'approved' && order.status !== 'pending_approval') {
      return res.status(400).json({ error: 'Order must be approved before generating invoice' });
    }

    // Check if invoice already exists
    const existingInvoice = await Invoice.findOne({ orderId });
    if (existingInvoice) {
      return res.status(400).json({ error: 'Invoice already exists for this order' });
    }

    // Calculate due date based on payment terms
    const invoiceDate = new Date();
    const dueDate = new Date(invoiceDate);
    const days = parseInt(paymentTerms.split(' ')[1]) || 30;
    dueDate.setDate(dueDate.getDate() + days);

    // Create simplified invoice structure
    const invoiceData = {
      orderId: order._id,
      invoiceDate,
      dueDate,
      amount: order.totals?.grandTotal || 0,
      paymentTerms,
      notes,
      generatedBy: req.user._id,
      status: 'sent'
    };
    
    // Add customerId only if it exists
    if (order.customerId) {
      invoiceData.customerId = order.customerId;
    }
    
    // Add branchId only if it exists
    if (order.branchId) {
      invoiceData.branchId = order.branchId;
    }

    const invoice = new Invoice(invoiceData);

    await invoice.save();

    // Update order with invoice reference
    order.invoiceId = invoice._id;
    order.invoiceStatus = 'generated';
    await order.save();

    res.status(201).json({ 
      message: 'Invoice generated successfully',
      invoice 
    });
  } catch (error) {
    console.error('Generate invoice error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate invoice' });
  }
};

// Get all invoices (admin)
exports.getAllInvoices = async (req, res) => {
  try {
    const { status, customerId, page = 1, limit = 20 } = req.query;
    
    const filter = {};
    if (status) filter.status = status;
    if (customerId) filter.customerId = customerId;

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'companyName')
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Invoice.countDocuments(filter);

    res.json({
      invoices,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

// Get single invoice
exports.getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId')
      .populate('branchId')
      .populate('orderId');

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    // Manually populate generatedBy, handling hardcoded admin
    const populatedInvoice = invoice.toObject();
    
    if (populatedInvoice.generatedBy && populatedInvoice.generatedBy !== 'admin') {
      try {
        const User = require('../models/User');
        const user = await User.findById(populatedInvoice.generatedBy).select('firstName lastName email');
        if (user) {
          populatedInvoice.generatedBy = user;
        }
      } catch (err) {
        // Keep original generatedBy if population fails
      }
    } else if (populatedInvoice.generatedBy === 'admin') {
      populatedInvoice.generatedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com'
      };
    }

    res.json({ invoice: populatedInvoice });
  } catch (error) {
    console.error('Get invoice error:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// Get invoice by order ID
exports.getInvoiceByOrderId = async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ orderId: req.params.orderId })
      .populate('customerId')
      .populate('branchId')
      .populate('orderId');

    if (!invoice) {
      return res.json({ 
        invoice: null, 
        message: 'No invoice generated for this order yet' 
      });
    }

    // Manually populate generatedBy, handling hardcoded admin
    const populatedInvoice = invoice.toObject();
    
    if (populatedInvoice.generatedBy && populatedInvoice.generatedBy !== 'admin') {
      try {
        const User = require('../models/User');
        const user = await User.findById(populatedInvoice.generatedBy).select('firstName lastName email');
        if (user) {
          populatedInvoice.generatedBy = user;
        }
      } catch (err) {
        // Keep original generatedBy if population fails
      }
    } else if (populatedInvoice.generatedBy === 'admin') {
      populatedInvoice.generatedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com'
      };
    }

    res.json({ invoice: populatedInvoice });
  } catch (error) {
    console.error('Get invoice by order error:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// Get customer invoices (for customer portal)
exports.getCustomerInvoices = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const filter = { customerId };
    if (status) filter.status = status;

    const invoices = await Invoice.find(filter)
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Invoice.countDocuments(filter);

    res.json({
      invoices,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get customer invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

// Update invoice status
exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const invoice = await Invoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    invoice.status = status;
    if (status === 'paid') {
      invoice.paidAt = new Date();
    }

    await invoice.save();

    res.json({ 
      message: 'Invoice status updated successfully',
      invoice 
    });
  } catch (error) {
    console.error('Update invoice status error:', error);
    res.status(500).json({ error: 'Failed to update invoice status' });
  }
};
