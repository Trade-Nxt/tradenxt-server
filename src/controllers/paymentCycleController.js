const PaymentCycle = require('../models/PaymentCycle');
const Invoice = require('../models/Invoice');
const InvoiceSetting = require('../models/InvoiceSetting');

// Helper: get cycle days from payment terms
const getCycleDays = (terms) => {
  if (terms === 'Immediate') return 0;
  return parseInt(terms.split(' ')[1]) || 30;
};

// Called after invoice generation — attaches invoice to an open cycle or creates one
exports.attachInvoiceToCycle = async (invoice) => {
  const Customer = require('../models/Customer');
  let { customerId, vendorId } = invoice;
  if (!customerId || !vendorId) return null;

  // Resolve to main client (in case customerId is a branch)
  const cust = await Customer.findById(customerId).select('customerType parentCustomerId mainAdminId');
  if (cust?.customerType === 'branch') {
    customerId = cust.parentCustomerId || cust.mainAdminId || customerId;
  }

  // Get payment terms from InvoiceSetting (client-level)
  let setting = await InvoiceSetting.findOne({ customerId, isActive: true });
  if (!setting && invoice.paymentTerms) {
    setting = { paymentTerms: invoice.paymentTerms };
  }
  if (!setting) return null;

  const cycleDays = getCycleDays(setting.paymentTerms);

  const now = new Date();

  if (cycleDays === 0) {
    // Immediate payment — create a single-invoice cycle that is immediately due
    const cycle = await PaymentCycle.create({
      customerId,
      vendorId,
      paymentTerms: 'Immediate',
      cycleStart: now,
      cycleEnd: now,
      dueDate: now,
      invoices: [invoice._id],
      totalAmount: invoice.totals?.grandTotal || invoice.amount || 0,
      status: 'due'
    });
    return cycle;
  }

  // Find an open cycle for this client-vendor pair that hasn't ended yet
  let cycle = await PaymentCycle.findOne({
    customerId,
    vendorId,
    status: 'open',
    cycleEnd: { $gt: now }
  });

  if (cycle) {
    cycle.invoices.push(invoice._id);
    cycle.totalAmount += invoice.totals?.grandTotal || invoice.amount || 0;
    await cycle.save();
  } else {
    // Create new cycle
    const cycleEnd = new Date(now);
    cycleEnd.setDate(cycleEnd.getDate() + cycleDays);
    const dueDate = new Date(cycleEnd);

    cycle = await PaymentCycle.create({
      customerId,
      vendorId,
      paymentTerms: setting.paymentTerms,
      cycleStart: now,
      cycleEnd,
      dueDate,
      invoices: [invoice._id],
      totalAmount: invoice.totals?.grandTotal || invoice.amount || 0,
      status: 'open'
    });
  }

  return cycle;
};

// List all payment cycles
exports.getAll = async (req, res) => {
  try {
    const { status, customerId, vendorId, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (customerId) filter.customerId = customerId;
    if (vendorId) filter.vendorId = vendorId;

    // First, auto-update statuses for cycles that have transitioned
    const now = new Date();
    await PaymentCycle.updateMany(
      { status: 'open', dueDate: { $lte: now } },
      { status: 'overdue' }
    );
    await PaymentCycle.updateMany(
      { status: 'open', cycleEnd: { $lte: now }, dueDate: { $gt: now } },
      { status: 'due' }
    );

    const cycles = await PaymentCycle.find(filter)
      .populate('customerId', 'companyName customerCode')
      .populate('vendorId', 'companyName vendorCode')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await PaymentCycle.countDocuments(filter);

    res.json({
      success: true,
      data: cycles,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get single payment cycle with full invoice details
exports.getById = async (req, res) => {
  try {
    // Auto-update status before fetching
    const now = new Date();
    await PaymentCycle.updateOne(
      { _id: req.params.id, status: 'open', dueDate: { $lte: now } },
      { status: 'overdue' }
    );
    await PaymentCycle.updateOne(
      { _id: req.params.id, status: 'open', cycleEnd: { $lte: now }, dueDate: { $gt: now } },
      { status: 'due' }
    );

    const cycle = await PaymentCycle.findById(req.params.id)
      .populate('customerId', 'companyName customerCode gstin billToAddress')
      .populate('vendorId', 'companyName vendorCode');

    if (!cycle) return res.status(404).json({ success: false, error: 'Payment cycle not found' });

    // Populate invoices with order details
    const invoices = await Invoice.find({ _id: { $in: cycle.invoices } })
      .populate('orderId', 'orderNumber orderType status createdAt')
      .sort({ createdAt: 1 });

    res.json({ success: true, data: { ...cycle.toObject(), invoiceDetails: invoices } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Mark payment cycle as paid
exports.markPaid = async (req, res) => {
  try {
    const cycle = await PaymentCycle.findById(req.params.id);
    if (!cycle) return res.status(404).json({ success: false, error: 'Payment cycle not found' });

    if (cycle.status === 'paid') {
      return res.status(400).json({ success: false, error: 'Already marked as paid' });
    }

    cycle.status = 'paid';
    cycle.paidAt = new Date();
    await cycle.save();

    // Mark all invoices in this cycle as paid
    await Invoice.updateMany(
      { _id: { $in: cycle.invoices } },
      { status: 'paid', paidAt: new Date() }
    );

    res.json({ success: true, message: 'Payment cycle marked as paid', data: cycle });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
