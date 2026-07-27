const DeliveryChallan = require('../models/DeliveryChallan');

exports.getChallanByOrder = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findOne({ orderId: req.params.orderId })
      .populate('orderId', 'orderNumber orderType status')
      .populate('invoiceId', 'invoiceNumber');
    if (!challan) return res.status(404).json({ success: false, message: 'No delivery challan found for this order' });
    res.json({ success: true, data: challan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getChallanById = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findById(req.params.id)
      .populate('orderId', 'orderNumber orderType status')
      .populate('invoiceId', 'invoiceNumber');
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });
    res.json({ success: true, data: challan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getChallanByNumber = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findOne({ challanNumber: req.params.challanNumber });
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });
    res.json({ success: true, data: challan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getAllChallans = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, challanType, startDate, endDate, invoiceStatus, branchId, periodPreset } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (challanType) filter.challanType = challanType;
    if (invoiceStatus) filter.invoiceStatus = invoiceStatus;
    if (branchId) filter.branchId = branchId;

    // Resolve date range from periodPreset or explicit dates
    let resolvedStart = startDate;
    let resolvedEnd = endDate;
    if (periodPreset) {
      const now = new Date();
      if (periodPreset === '15days') {
        resolvedStart = new Date(now - 15 * 24 * 60 * 60 * 1000).toISOString();
        resolvedEnd = now.toISOString();
      } else if (periodPreset === 'monthly') {
        resolvedStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        resolvedEnd = now.toISOString();
      } else if (periodPreset === '45days') {
        resolvedStart = new Date(now - 45 * 24 * 60 * 60 * 1000).toISOString();
        resolvedEnd = now.toISOString();
      }
    }
    if (resolvedStart || resolvedEnd) {
      filter.challanDate = {};
      if (resolvedStart) filter.challanDate.$gte = new Date(resolvedStart);
      if (resolvedEnd)   filter.challanDate.$lte = new Date(resolvedEnd);
    }

    const total = await DeliveryChallan.countDocuments(filter);
    const challans = await DeliveryChallan.find(filter)
      .populate('orderId', 'orderNumber orderType status')
      .populate('invoiceId', 'invoiceNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    res.json({
      success: true,
      data: challans,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.cancelChallan = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findById(req.params.id);
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });
    if (challan.status === 'cancelled') return res.status(400).json({ success: false, message: 'Challan is already cancelled' });

    challan.status = 'cancelled';
    challan.cancellationReason = req.body.reason || '';
    await challan.save();

    res.json({ success: true, data: challan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Manually generate challan for an already-shipped order (super_admin only)
exports.generateChallanManually = async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Order = require('../models/Order');

    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID format' });
    }

    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (!['shipped', 'delivered', 'approved', 'processing', 'placed'].includes(order.status)) {
      return res.status(400).json({ success: false, message: `Challan cannot be generated for orders with status: ${order.status}` });
    }

    const { generateChallanForOrder } = require('../services/deliveryChallanService');
    const challan = await generateChallanForOrder(order, req.user._id);
    res.json({ success: true, data: challan });
  } catch (err) {
    console.error('generateChallanManually error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};
