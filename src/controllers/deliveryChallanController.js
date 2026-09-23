const DeliveryChallan = require('../models/DeliveryChallan');
const Order = require('../models/Order');
const ChallanBrandingProfile = require('../models/ChallanBrandingProfile');
const jwt = require('jsonwebtoken');
const { logger } = require('../middleware/errorHandler');

// Helper: verify the requesting user is allowed to see this challan.
// central_admin and branch_admin can only see challans for their own customer's orders.
async function assertClientAccess(challan, req) {
  const role = req.user?.role || req.user?.userType;
  if (role === 'super_admin') return; // unrestricted
  if (!['central_admin', 'branch_admin'].includes(role)) return;

  const order = await Order.findById(challan.orderId).select('customerId branchId');
  if (!order) return;

  const rawCid = req.user.customerId;
  const userCustomerId = (rawCid?._id ?? rawCid)?.toString();
  if (!userCustomerId) return;

  const orderCustomerIds = [
    order.customerId?.toString(),
    order.branchId?.toString()
  ].filter(Boolean);

  if (orderCustomerIds.length && !orderCustomerIds.includes(userCustomerId)) {
    const err = new Error('Access denied — this challan does not belong to your account');
    err.status = 403;
    throw err;
  }
}

// Helper: attach branding profile to challan response when useCustomBranding is true
async function attachBranding(challan, req) {
  const obj = challan.toObject ? challan.toObject() : challan;
  // orderId is already populated with customerId, branchId, deliveryRecipientName
  const populatedOrder = obj.orderId;
  const customerId = populatedOrder?.customerId || populatedOrder?.branchId || null;
  if (!customerId) return obj;
  const profile = await ChallanBrandingProfile.findOne({ customerId }).lean();
  if (profile?.useCustomBranding) {
    obj.brandingProfile = profile;
    obj.deliveryRecipientName = populatedOrder?.deliveryRecipientName || null;
  }
  return obj;
}

exports.getChallanByOrder = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findOne({ orderId: req.params.orderId })
      .populate('orderId', 'orderNumber orderType status customerId branchId deliveryRecipientName')
      .populate('invoiceId', 'invoiceNumber');
    if (!challan) return res.status(404).json({ success: false, message: 'No delivery challan found for this order' });
    await assertClientAccess(challan, req);
    const data = await attachBranding(challan, req);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.getChallanById = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findById(req.params.id)
      .populate('orderId', 'orderNumber orderType status customerId branchId deliveryRecipientName')
      .populate('invoiceId', 'invoiceNumber');
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });
    await assertClientAccess(challan, req);
    const data = await attachBranding(challan, req);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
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

    res.json({ success: true, data: challans, total, page: parseInt(page), totalPages: Math.ceil(total / limit) });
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

// POST /api/v1/challans/:id/pdf-token
// Issues a short-lived (3 min), challan-scoped JWT for use as ?token= on the PDF iframe src.
// The token payload marks it as pdf_view only — getChallanPdf rejects any other token type.
exports.issuePdfToken = async (req, res) => {
  try {
    const challan = await DeliveryChallan.findById(req.params.id).select('_id orderId');
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });
    await assertClientAccess(challan, req);

    const payload = {
      sub:       req.user._id,
      purpose:   'pdf_view',
      challanId: challan._id.toString()
    };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '3m' });
    res.json({ success: true, token });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

// GET /api/v1/challans/:id/pdf — streams the DC as an inline PDF
// Accepts a scoped pdf_view token (issued by issuePdfToken) via ?token= query param.
exports.getChallanPdf = async (req, res) => {
  try {
    // Verify the token is a scoped pdf_view token for this specific challan
    const rawToken = req.query.token || req.header('Authorization')?.replace('Bearer ', '');
    logger.info('[getChallanPdf] token present:', { hasToken: !!rawToken, challanId: req.params.id });
    if (!rawToken) return res.status(401).json({ success: false, message: 'No token provided' });

    let decoded;
    try {
      decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
    } catch (e) {
      logger.error('[getChallanPdf] token verify failed', { error: e.message });
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    logger.info('[getChallanPdf] decoded token', { purpose: decoded.purpose, challanId: decoded.challanId, paramId: req.params.id });
    if (decoded.purpose !== 'pdf_view' || decoded.challanId !== req.params.id) {
      return res.status(403).json({ success: false, message: 'Token not valid for this resource' });
    }

    const challan = await DeliveryChallan.findById(req.params.id);
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found' });

    let buffer;
    try {
      const { generateChallanPdf } = require('../services/deliveryChallanService');
      buffer = await generateChallanPdf(challan);
    } catch (pdfErr) {
      logger.error('[getChallanPdf] PDF generation failed', { challanId: req.params.id, error: pdfErr.message });
      return res.status(500).json({ success: false, message: 'Failed to generate PDF. Please try again or contact support.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${challan.challanNumber}.pdf"`);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Frame-Options', 'SAMEORIGIN'); // allow same-origin iframe
    res.send(buffer);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

// POST /api/v1/orders/:orderId/challan/generate — super_admin manual trigger
exports.generateChallanManually = async (req, res) => {
  try {
    const mongoose = require('mongoose');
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
