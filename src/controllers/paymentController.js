const ClientPayment = require('../models/ClientPayment');
const VendorPayment = require('../models/VendorPayment');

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
      .populate('orderId', 'orderNumber status')
      .populate('invoiceId', 'invoiceNumber')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ClientPayment.countDocuments(filter);

    // Summary stats
    const stats = await ClientPayment.aggregate([
      { $group: { _id: '$status', total: { $sum: '$totalDue' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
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

    const EscrowWallet = require('../models/EscrowWallet');
    const WalletTransaction = require('../models/WalletTransaction');
    const { getOrCreateWallet } = require('./walletController');

    const isAdmin = req.user?.role === 'super_admin';
    const customerId = payment.customerId;
    const clientWallet = await getOrCreateWallet('client', customerId, 'Customer', '');

    // Balance check — only for client-initiated payments, admin can bypass
    if (!isAdmin) {
      const available = clientWallet.balance - clientWallet.holdAmount;
      if (available < payment.totalDue) {
        return res.status(400).json({
          success: false,
          error: `Insufficient wallet balance. Required: ₹${payment.totalDue.toFixed(2)}, Available: ₹${available.toFixed(2)}. Please add funds to your wallet first.`
        });
      }

      // Deduct from client wallet
      clientWallet.balance -= payment.totalDue;
      await clientWallet.save();

      // Log client debit transaction
      await WalletTransaction.create({
        walletId: clientWallet._id,
        type: 'debit',
        amount: payment.totalDue,
        balanceAfter: clientWallet.balance,
        description: `Payment for order`,
        referenceType: 'order_payment',
        referenceId: payment.orderId,
        approvalStatus: 'auto_approved',
        initiatedBy: req.user?._id && req.user._id !== 'admin' ? req.user._id : null
      });
    }

    // Credit platform (admin) wallet
    const platformWallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    platformWallet.balance += payment.totalDue;
    await platformWallet.save();

    // Log platform credit transaction
    const initiator = req.user?._id && req.user._id !== 'admin' ? req.user._id : null;
    await WalletTransaction.create({
      walletId: platformWallet._id,
      type: 'credit',
      amount: payment.totalDue,
      balanceAfter: platformWallet.balance,
      description: `Client payment received for order${isAdmin ? ' (admin override)' : ''}`,
      referenceType: 'order_payment',
      referenceId: payment.orderId,
      approvalStatus: 'auto_approved',
      initiatedBy: initiator
    });

    // Mark payment as paid
    payment.status = 'paid';
    payment.paidAt = new Date();
    payment.paymentReference = paymentReference || `WAL-${Date.now()}`;
    payment.notes = notes || payment.notes;
    await payment.save();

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
    if (vendorId) filter.vendorId = vendorId;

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

    const EscrowWallet = require('../models/EscrowWallet');
    const WalletTransaction = require('../models/WalletTransaction');
    const { getOrCreateWallet } = require('./walletController');

    // Get platform wallet and check balance
    const platformWallet = await getOrCreateWallet('platform', null, null, 'TradeNXT Platform');
    if (platformWallet.balance < payment.netPayable) {
      return res.status(400).json({
        success: false,
        error: `Insufficient platform balance. Required: ₹${payment.netPayable.toFixed(2)}, Available: ₹${platformWallet.balance.toFixed(2)}`
      });
    }

    // Deduct from platform wallet
    platformWallet.balance -= payment.netPayable;
    await platformWallet.save();

    // Log platform debit transaction
    await WalletTransaction.create({
      walletId: platformWallet._id,
      type: 'debit',
      amount: payment.netPayable,
      balanceAfter: platformWallet.balance,
      description: `Vendor settlement for order`,
      referenceType: 'vendor_settlement',
      referenceId: payment.orderId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?.id && req.user.id !== 'admin' ? req.user.id : null
    });

    // Credit vendor wallet
    const vendorId = payment.vendorId;
    const vendorWallet = await getOrCreateWallet('vendor', vendorId, 'Vendor', '');
    vendorWallet.balance += payment.netPayable;
    await vendorWallet.save();

    // Log vendor credit transaction
    await WalletTransaction.create({
      walletId: vendorWallet._id,
      type: 'credit',
      amount: payment.netPayable,
      balanceAfter: vendorWallet.balance,
      description: `Settlement received for order`,
      referenceType: 'vendor_settlement',
      referenceId: payment.orderId,
      approvalStatus: 'auto_approved',
      initiatedBy: req.user?.id && req.user.id !== 'admin' ? req.user.id : null
    });

    // Mark payment as settled
    payment.status = 'settled';
    payment.settledAt = new Date();
    payment.paymentReference = paymentReference || `SET-${Date.now()}`;
    payment.notes = notes || payment.notes;
    await payment.save();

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

    res.json({
      success: true,
      data: {
        clientPaidTotal: clientPaid[0]?.total || 0,
        vendorSettledTotal: vendorSettled[0]?.total || 0,
        clientPendingTotal: clientPending[0]?.total || 0,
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

// ─── Recalculate Payment Records (fix existing records after margin engine fix) ─

exports.recalculatePayment = async (req, res) => {
  try {
    const Product = require('../models/Product');
    const Order = require('../models/Order');
    const payment = await ClientPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });

    const order = await Order.findById(payment.orderId);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

    // Recalculate vendor cost from product base prices
    let totalVendorCost = 0;
    for (const item of (order.items || [])) {
      const product = await Product.findById(item.productId).select('pricing');
      const basePrice = product?.pricing?.basePrice || item.unitPrice;
      totalVendorCost += basePrice * item.quantity;
    }

    const orderSubtotal = order.totals?.taxableAmount || order.totals?.subtotal || 0;
    let totalMarginAmount = orderSubtotal - totalVendorCost;
    if (totalMarginAmount < 0) totalMarginAmount = 0;
    if (totalVendorCost > orderSubtotal) totalVendorCost = orderSubtotal;

    payment.vendorPrice = Math.round(totalVendorCost * 100) / 100;
    payment.marginApplied = Math.round(totalMarginAmount * 100) / 100;
    payment.tradeNxtPrice = orderSubtotal;
    await payment.save();

    // Also fix vendor payment if exists
    const vendorPayment = await VendorPayment.findOne({ orderId: payment.orderId });
    if (vendorPayment) {
      const platformFeeAmount = Math.round(totalVendorCost * vendorPayment.platformFeePercent / 100 * 100) / 100;
      vendorPayment.vendorPrice = Math.round(totalVendorCost * 100) / 100;
      vendorPayment.platformFeeAmount = platformFeeAmount;
      vendorPayment.netPayable = Math.round((totalVendorCost - platformFeeAmount) * 100) / 100;
      await vendorPayment.save();
    }

    res.json({ success: true, data: payment, vendorPayment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Recalculate ALL payment records ──────────────────────────────────────────

exports.recalculateAllPayments = async (req, res) => {
  try {
    const Product = require('../models/Product');
    const Order = require('../models/Order');
    const allPayments = await ClientPayment.find({});
    let fixed = 0;

    for (const payment of allPayments) {
      const order = await Order.findById(payment.orderId);
      if (!order || !order.items?.length) continue;

      let totalVendorCost = 0;
      for (const item of order.items) {
        const product = await Product.findById(item.productId).select('pricing');
        const basePrice = product?.pricing?.basePrice || item.unitPrice;
        totalVendorCost += basePrice * item.quantity;
      }

      const orderSubtotal = order.totals?.taxableAmount || order.totals?.subtotal || 0;
      let totalMarginAmount = orderSubtotal - totalVendorCost;
      if (totalMarginAmount < 0) totalMarginAmount = 0;
      if (totalVendorCost > orderSubtotal) totalVendorCost = orderSubtotal;

      payment.vendorPrice = Math.round(totalVendorCost * 100) / 100;
      payment.marginApplied = Math.round(totalMarginAmount * 100) / 100;
      payment.tradeNxtPrice = orderSubtotal;
      await payment.save();

      // Fix vendor payment
      const vendorPayment = await VendorPayment.findOne({ orderId: payment.orderId });
      if (vendorPayment) {
        const platformFeeAmount = Math.round(totalVendorCost * vendorPayment.platformFeePercent / 100 * 100) / 100;
        vendorPayment.vendorPrice = Math.round(totalVendorCost * 100) / 100;
        vendorPayment.platformFeeAmount = platformFeeAmount;
        vendorPayment.netPayable = Math.round((totalVendorCost - platformFeeAmount) * 100) / 100;
        await vendorPayment.save();
      }
      fixed++;
    }

    res.json({ success: true, message: `Recalculated ${fixed} payment records` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ─── Vendor-facing: My Payments (for vendor portal) ───────────────────────────

exports.getMyVendorPayments = async (req, res) => {
  try {
    const vendorId = req.vendorId;
    if (!vendorId) return res.status(400).json({ success: false, error: 'Vendor context required' });

    const mongoose = require('mongoose');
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

    const mongoose = require('mongoose');
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { customerId };
    if (status) filter.status = status;

    // Auto-mark overdue
    await ClientPayment.updateMany(
      { customerId, status: { $in: ['pending', 'invoiced'] }, dueDate: { $lte: new Date() } },
      { status: 'overdue' }
    );

    const payments = await ClientPayment.find(filter)
      .select('-vendorPrice -marginApplied')
      .populate('orderId', 'orderNumber')
      .populate('invoiceId', 'invoiceNumber')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ClientPayment.countDocuments(filter);

    const stats = await ClientPayment.aggregate([
      { $match: { customerId: new mongoose.Types.ObjectId(String(customerId)) } },
      { $group: { _id: '$status', total: { $sum: '$totalDue' }, count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: payments, stats, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
