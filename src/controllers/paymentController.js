const ClientPayment = require('../models/ClientPayment');
const VendorPayment = require('../models/VendorPayment');
const EscrowWallet = require('../models/EscrowWallet');
const WalletTransaction = require('../models/WalletTransaction');
const Invoice = require('../models/Invoice');
const mongoose = require('mongoose');
const { getOrCreateWallet } = require('./walletController');
const { upload, uploadToS3 } = require('../services/s3Storage');
const { logAudit } = require('../services/auditService');

exports.uploadMiddleware = upload.single('proof');

// ─── Client Payments (Receivables — Client owes TradeNXT) ─────────────────────

exports.getClientPayments = async (req, res) => {
  try {
    const { status, customerId, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (customerId) filter.customerId = customerId;

    // Auto-mark overdue
    await ClientPayment.updateMany(
      { status: { $in: ['pending', 'invoiced'] }, dueDate: { $lte: new Date() } },
      { status: 'overdue' }
    );

    const payments = await ClientPayment.find(filter)
      .populate('customerId', 'companyName customerCode')
      .populate('branchId', 'companyName branchName')
      .populate('consolidatedInvoiceId', 'invoiceNumber invoiceDate dueDate paymentTerms amount orderIds')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ClientPayment.countDocuments(filter);

    const stats = await ClientPayment.aggregate([
      { $group: { _id: '$status', total: { $sum: '$totalDue' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.getClientPaymentById = async (req, res) => {
  try {
    const payment = await ClientPayment.findById(req.params.id)
      .populate('customerId', 'companyName customerCode gstin addresses')
      .populate('branchId', 'companyName branchName gstin billToAddress')
      .populate({
        path: 'consolidatedInvoiceId',
        select: 'invoiceNumber invoiceDate dueDate paymentTerms amount orderIds items totals billingAddress shippingAddress'
      })
      .populate('orderIds', 'orderNumber createdAt status items');

    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });

    // Scope check for non-admin
    if (req.customerId) {
      const cid = String(req.customerId);
      if (String(payment.customerId?._id || payment.customerId) !== cid) {
        return res.status(403).json({ success: false, error: 'Access denied' });
      }
    }

    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.getClientPaymentByInvoice = async (req, res) => {
  try {
    const payment = await ClientPayment.findOne({ consolidatedInvoiceId: req.params.invoiceId })
      .select('-vendorPrice -marginApplied')
      .populate('consolidatedInvoiceId', 'invoiceNumber invoiceDate dueDate paymentTerms amount orderIds');
    if (!payment) return res.json({ success: true, data: null });

    // Scope check for non-admin
    if (req.customerId) {
      const cid = String(req.customerId);
      if (String(payment.customerId) !== cid) {
        return res.status(403).json({ success: false, error: 'Access denied' });
      }
    }
    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.markClientPaidWithProof = async (req, res) => {
  try {
    const payment = await ClientPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });
    if (payment.status === 'paid') return res.status(400).json({ success: false, error: 'Already paid' });

    let proofData = null;
    if (req.file) {
      const uploaded = await uploadToS3(req.file, 'payment-proofs');
      proofData = { ...uploaded, uploadedAt: new Date() };
    }

    const { paymentReference, notes } = req.body;
    payment.status = 'paid';
    payment.paidAt = new Date();
    payment.paymentReference = paymentReference || `ADMIN-${Date.now()}`;
    if (notes) payment.notes = notes;
    if (proofData) payment.proofOfPayment = proofData;
    await payment.save();

    // Credit platform wallet for admin-recorded external payment
    const platformWallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    const updatedPlatform = await EscrowWallet.findByIdAndUpdate(
      platformWallet._id, { $inc: { balance: payment.totalDue } }, { new: true }
    );
    await WalletTransaction.create({
      walletId: platformWallet._id, type: 'credit', amount: payment.totalDue,
      balanceAfter: updatedPlatform.balance,
      description: `Admin-recorded client payment (with proof) for consolidated invoice`,
      referenceType: 'order_payment', referenceId: payment.consolidatedInvoiceId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
    });

    const paidAt = payment.paidAt;
    await Invoice.findByIdAndUpdate(payment.consolidatedInvoiceId, { status: 'paid', paidAt });
    if (payment.orderIds?.length > 0) {
      await Invoice.updateMany(
        { invoiceType: 'single', orderId: { $in: payment.orderIds }, isVendorInvoice: { $ne: true } },
        { status: 'paid', paidAt }
      );
    }

    // Audit: consolidated invoice paid
    const consolidatedInvoice = await Invoice.findById(payment.consolidatedInvoiceId).select('invoiceNumber');
    if (payment.customerId && consolidatedInvoice) {
      logAudit({
        customerId: payment.customerId,
        branchId: payment.branchId || null,
        actor: req.user,
        category: 'invoice',
        action: 'invoice.paid',
        description: `Consolidated invoice ${consolidatedInvoice.invoiceNumber} marked paid — ₹${payment.totalDue.toLocaleString()} (with proof)`,
        entityType: 'invoice',
        entityId: consolidatedInvoice._id,
        entityRef: consolidatedInvoice.invoiceNumber,
        metadata: { paymentNumber: payment.paymentNumber, totalDue: payment.totalDue, orderCount: payment.orderIds?.length || 0 }
      });
      if (payment.orderIds?.length > 0) {
        logAudit({
          customerId: payment.customerId,
          branchId: payment.branchId || null,
          actor: req.user,
          category: 'invoice',
          action: 'invoice.paid',
          description: `${payment.orderIds.length} single invoice${payment.orderIds.length > 1 ? 's' : ''} marked paid under ${consolidatedInvoice.invoiceNumber}`,
          entityType: 'invoice',
          entityId: consolidatedInvoice._id,
          entityRef: consolidatedInvoice.invoiceNumber,
          metadata: { paymentNumber: payment.paymentNumber, orderCount: payment.orderIds.length }
        });
      }
    }

    // Audit: payment paid (with proof)
    if (payment.customerId) {
      logAudit({
        customerId: payment.customerId,
        branchId: payment.branchId || null,
        actor: req.user,
        category: 'payment',
        action: 'payment.paid',
        description: `Payment ${payment.paymentNumber} marked as paid (with proof) — ₹${payment.totalDue.toLocaleString()}`,
        entityType: 'payment',
        entityId: payment._id,
        entityRef: payment.paymentNumber,
        metadata: { totalDue: payment.totalDue, paymentReference: payment.paymentReference, withProof: true }
      });
    }

    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.markClientPaid = async (req, res) => {
  try {
    const { paymentReference, notes } = req.body;
    const payment = await ClientPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });
    if (payment.status === 'paid') return res.status(400).json({ success: false, error: 'Already paid' });

    const isAdmin = req.user?.role === 'super_admin';
    const customerId = payment.customerId;
    const paymentBranchId = payment.branchId || null;

    if (!isAdmin) {
      const clientWallet = await getOrCreateWallet('client', customerId, 'Customer', '', paymentBranchId);
      const result = await EscrowWallet.findOneAndUpdate(
        { _id: clientWallet._id, $expr: { $gte: [{ $subtract: ['$balance', '$holdAmount'] }, payment.totalDue] } },
        { $inc: { balance: -payment.totalDue } },
        { new: true }
      );
      if (!result) {
        const fresh = await EscrowWallet.findById(clientWallet._id);
        const available = (fresh?.balance || 0) - (fresh?.holdAmount || 0);
        return res.status(400).json({
          success: false,
          error: `Insufficient wallet balance. Required: ₹${payment.totalDue.toFixed(2)}, Available: ₹${available.toFixed(2)}. Please add funds to your wallet first.`
        });
      }
      await WalletTransaction.create({
        walletId: clientWallet._id, type: 'debit', amount: payment.totalDue,
        balanceAfter: result.balance,
        description: `Invoice payment - ₹${payment.totalDue.toFixed(2)}`,
        referenceType: 'invoice_payment', referenceId: payment.consolidatedInvoiceId,
        approvalStatus: 'auto_approved',
        initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
      });
    }

    // Credit platform wallet — either from client wallet debit or admin-recorded external payment.
    const platformWallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    const updatedPlatform = await EscrowWallet.findByIdAndUpdate(
      platformWallet._id, { $inc: { balance: payment.totalDue } }, { new: true }
    );
    await WalletTransaction.create({
      walletId: platformWallet._id, type: 'credit', amount: payment.totalDue,
      balanceAfter: updatedPlatform.balance,
      description: isAdmin ? `Admin-recorded client payment for consolidated invoice` : `Client payment received for consolidated invoice`,
      referenceType: 'order_payment', referenceId: payment.consolidatedInvoiceId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
    });

    // Mark payment and consolidated invoice as paid
    payment.status = 'paid';
    payment.paidAt = new Date();
    payment.paymentReference = paymentReference || `WAL-${Date.now()}`;
    payment.notes = notes || payment.notes;
    await payment.save();

    const paidAt = new Date();

    // Mark consolidated invoice paid
    await Invoice.findByIdAndUpdate(payment.consolidatedInvoiceId, { status: 'paid', paidAt });

    // Mark all single invoices for the orders in this cycle paid
    if (payment.orderIds?.length > 0) {
      await Invoice.updateMany(
        { invoiceType: 'single', orderId: { $in: payment.orderIds }, isVendorInvoice: { $ne: true } },
        { status: 'paid', paidAt }
      );
    }

    // Audit: consolidated invoice paid
    const consolidatedInvoice = await Invoice.findById(payment.consolidatedInvoiceId).select('invoiceNumber');
    if (payment.customerId && consolidatedInvoice) {
      logAudit({
        customerId: payment.customerId,
        branchId: payment.branchId || null,
        actor: req.user,
        category: 'invoice',
        action: 'invoice.paid',
        description: `Consolidated invoice ${consolidatedInvoice.invoiceNumber} marked paid — ₹${payment.totalDue.toLocaleString()}${isAdmin ? ' (admin recorded)' : ' (wallet debit)'}`,
        entityType: 'invoice',
        entityId: consolidatedInvoice._id,
        entityRef: consolidatedInvoice.invoiceNumber,
        metadata: { paymentNumber: payment.paymentNumber, totalDue: payment.totalDue, orderCount: payment.orderIds?.length || 0, method: isAdmin ? 'admin' : 'wallet' }
      });
      if (payment.orderIds?.length > 0) {
        logAudit({
          customerId: payment.customerId,
          branchId: payment.branchId || null,
          actor: req.user,
          category: 'invoice',
          action: 'invoice.paid',
          description: `${payment.orderIds.length} single invoice${payment.orderIds.length > 1 ? 's' : ''} marked paid under ${consolidatedInvoice.invoiceNumber}`,
          entityType: 'invoice',
          entityId: consolidatedInvoice._id,
          entityRef: consolidatedInvoice.invoiceNumber,
          metadata: { paymentNumber: payment.paymentNumber, orderCount: payment.orderIds.length }
        });
      }
    }

    // Audit: payment paid
    if (payment.customerId) {
      logAudit({
        customerId: payment.customerId,
        branchId: payment.branchId || null,
        actor: req.user,
        category: 'payment',
        action: 'payment.paid',
        description: `Payment ${payment.paymentNumber} marked as paid — ₹${payment.totalDue.toLocaleString()}${isAdmin ? ' (admin recorded)' : ' (wallet debit)'}`,
        entityType: 'payment',
        entityId: payment._id,
        entityRef: payment.paymentNumber,
        metadata: { totalDue: payment.totalDue, paymentReference: payment.paymentReference, method: isAdmin ? 'admin' : 'wallet' }
      });
    }

    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Vendor Payments (Payables — TradeNXT owes Vendor) ────────────────────────

exports.getVendorPayments = async (req, res) => {
  try {
    const { status, vendorId, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (vendorId) filter.vendorId = new mongoose.Types.ObjectId(String(vendorId));

    const payments = await VendorPayment.find(filter)
      .populate('vendorId', 'companyName vendorCode')
      .populate('orderId', 'orderNumber status')
      .populate('vendorOrderId', 'vendorOrderNumber vendorStatus')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await VendorPayment.countDocuments(filter);

    const stats = await VendorPayment.aggregate([
      { $group: { _id: '$status', total: { $sum: '$netPayable' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.markVendorSettled = async (req, res) => {
  try {
    const { paymentReference, notes } = req.body;
    const payment = await VendorPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });
    if (payment.status === 'settled') return res.status(400).json({ success: false, error: 'Already settled' });

    // Deduct from platform wallet atomically
    const platformWallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    const updatedPlatform = await EscrowWallet.findOneAndUpdate(
      { _id: platformWallet._id, balance: { $gte: payment.netPayable } },
      { $inc: { balance: -payment.netPayable } },
      { new: true }
    );
    if (!updatedPlatform) {
      const fresh = await EscrowWallet.findById(platformWallet._id);
      return res.status(400).json({
        success: false,
        error: `Insufficient platform balance. Required: ₹${payment.netPayable.toFixed(2)}, Available: ₹${(fresh?.balance || 0).toFixed(2)}`
      });
    }

    // Mark payment as settled
    payment.status = 'settled';
    payment.settledAt = new Date();
    payment.paymentReference = paymentReference || `SET-${Date.now()}`;
    payment.notes = notes || payment.notes;
    await payment.save();

    // Log platform debit transaction (settlementNumber now available after save)
    await WalletTransaction.create({
      walletId: platformWallet._id,
      type: 'debit',
      amount: payment.netPayable,
      balanceAfter: updatedPlatform.balance,
      description: `Vendor settlement ${payment.settlementNumber} for order`,
      referenceType: 'vendor_settlement',
      referenceId: payment.orderId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
    });

    // Credit vendor wallet atomically
    const vendorId = payment.vendorId;
    const vendorWallet = await getOrCreateWallet('vendor', vendorId, 'Vendor', '');
    const updatedVendor = await EscrowWallet.findByIdAndUpdate(
      vendorWallet._id,
      { $inc: { balance: payment.netPayable } },
      { new: true }
    );

    // Log vendor credit transaction
    await WalletTransaction.create({
      walletId: vendorWallet._id,
      type: 'credit',
      amount: payment.netPayable,
      balanceAfter: updatedVendor.balance,
      description: `Settlement ${payment.settlementNumber} received for order`,
      referenceType: 'vendor_settlement',
      referenceId: payment.orderId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
    });

    // Update vendor invoice status to settled
    await Invoice.updateMany(
      { vendorOrderId: payment.vendorOrderId, isVendorInvoice: true },
      { status: 'settled', paidAt: payment.settledAt }
    );

    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.confirmDelivery = async (req, res) => {
  try {
    const payment = await VendorPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });
    if (payment.status !== 'pending') return res.status(400).json({ success: false, error: 'Payment not in pending state' });

    payment.status = 'delivery_confirmed';
    // Set settlement date to 3 business days from now
    const settlement = new Date();
    settlement.setDate(settlement.getDate() + 3);
    payment.settlementDate = settlement;
    await payment.save();

    res.json({ success: true, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Escrow Summary ───────────────────────────────────────────────────────────

exports.getEscrowSummary = async (req, res) => {
  try {
    const clientPaid = await ClientPayment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$totalDue' } } }
    ]);

    const vendorSettled = await VendorPayment.aggregate([
      { $match: { status: 'settled' } },
      { $group: { _id: null, total: { $sum: '$netPayable' } } }
    ]);

    const clientPending = await ClientPayment.aggregate([
      { $match: { status: { $in: ['pending', 'invoiced', 'overdue'] } } },
      { $group: { _id: null, total: { $sum: '$totalDue' } } }
    ]);

    const vendorPending = await VendorPayment.aggregate([
      { $match: { status: { $in: ['pending', 'delivery_confirmed'] } } },
      { $group: { _id: null, total: { $sum: '$netPayable' } } }
    ]);

    const marginEarned = await ClientPayment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$marginApplied' } } }
    ]);

    const platformFees = await VendorPayment.aggregate([
      { $match: { status: 'settled' } },
      { $group: { _id: null, total: { $sum: '$platformFeeAmount' } } }
    ]);

    // Open consolidated invoice cycles — dueDate in the future, no ClientPayment yet
    const Invoice = require('../models/Invoice');
    const openCycles = await Invoice.aggregate([
      { $match: { invoiceType: 'consolidated', isVendorInvoice: { $ne: true }, dueDate: { $gt: new Date() } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
    ]);

    res.json({
      success: true,
      data: {
        clientPaidTotal: clientPaid[0]?.total || 0,
        vendorSettledTotal: vendorSettled[0]?.total || 0,
        clientPendingTotal: clientPending[0]?.total || 0,
        clientOpenCyclesTotal: openCycles[0]?.total || 0,
        clientOpenCyclesCount: openCycles[0]?.count || 0,
        clientTotalExposure: (clientPending[0]?.total || 0) + (openCycles[0]?.total || 0),
        vendorPendingTotal: vendorPending[0]?.total || 0,
        marginEarned: marginEarned[0]?.total || 0,
        platformFeesEarned: platformFees[0]?.total || 0,
        escrowBalance: (clientPaid[0]?.total || 0) - (vendorSettled[0]?.total || 0)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Recalculate Payment Records ─────────────────────────────────────────────

exports.recalculatePayment = async (req, res) => {
  try {
    const payment = await ClientPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });
    if (payment.status === 'paid') return res.status(400).json({ success: false, error: 'Cannot recalculate a paid payment' });

    const { createPaymentForConsolidatedInvoice } = require('../services/paymentService');
    const invoice = await require('../models/Invoice').findById(payment.consolidatedInvoiceId);
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });

    // Delete existing so idempotency check passes, then recreate
    await ClientPayment.findByIdAndDelete(payment._id);
    const recalculated = await createPaymentForConsolidatedInvoice(invoice);

    res.json({ success: true, data: recalculated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.recalculateAllPayments = async (req, res) => {
  res.json({ success: true, message: 'Payments are now per consolidated invoice.' });
};

// ─── Vendor-facing: My Payments (for vendor portal) ───────────────────────────

exports.getMyVendorPayments = async (req, res) => {
  try {
    const vendorId = req.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor context required' });

    const { status, page = 1, limit = 20 } = req.query;
    const filter = { vendorId };
    if (status) filter.status = status;

    const payments = await VendorPayment.find(filter)
      .select('-gstOnFee')
      .populate('orderId', 'orderNumber')
      .populate('vendorOrderId', 'vendorOrderNumber')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await VendorPayment.countDocuments(filter);

    const stats = await VendorPayment.aggregate([
      { $match: { vendorId: new mongoose.Types.ObjectId(String(vendorId)) } },
      { $group: { _id: '$status', total: { $sum: '$netPayable' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Client-facing: My Payments (for web portal) ─────────────────────────────

exports.getMyClientPayments = async (req, res) => {
  try {
    const customerId = req.customerId;
    if (!customerId) return res.status(400).json({ success: false, error: 'Customer context required' });

    const { status, page = 1, limit = 20 } = req.query;
    const filter = { customerId };
    if (status) filter.status = status;

    // Role-based scoping: branch_admin sees only their branch's payments
    const role = req.user.role || req.user.userType;
    const userBranchId = req.user.branchId?._id || req.user.branchId || null;
    if (role === 'branch_admin' && userBranchId) {
      filter.branchId = userBranchId;
    } else if (role === 'central_admin') {
      filter.branchId = userBranchId || null;
    }

    // Auto-mark overdue
    await ClientPayment.updateMany(
      { customerId, status: { $in: ['pending', 'invoiced'] }, dueDate: { $lte: new Date() } },
      { status: 'overdue' }
    );

    const payments = await ClientPayment.find(filter)
      .select('-vendorPrice -marginApplied')
      .populate('consolidatedInvoiceId', 'invoiceNumber invoiceDate dueDate paymentTerms amount orderIds')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ClientPayment.countDocuments(filter);

    const matchFilter = { customerId: new mongoose.Types.ObjectId(String(customerId)) };
    if (filter.branchId !== undefined) matchFilter.branchId = filter.branchId ? new mongoose.Types.ObjectId(String(filter.branchId)) : null;
    if (status) matchFilter.status = status;

    const stats = await ClientPayment.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$status', total: { $sum: '$totalDue' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
