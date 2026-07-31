const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const ctrl = require('../controllers/paymentController');

router.use(authenticate);

// ─── Admin routes (Dashboard) ─────────────────────────────────────────────────
router.get('/client', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getClientPayments);
router.get('/client/by-invoice/:invoiceId', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getClientPaymentByInvoice);
router.get('/client/:id', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getClientPaymentById);
router.post('/client/:id/pay', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.markClientPaid);
router.post('/client/:id/pay-with-proof', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.uploadMiddleware, ctrl.markClientPaidWithProof);

router.get('/vendor', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getVendorPayments);
router.post('/vendor/:id/settle', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.markVendorSettled);
router.post('/vendor/:id/confirm-delivery', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.confirmDelivery);

router.get('/escrow', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.getEscrowSummary);
router.post('/client/:id/recalculate', authorize([USER_ROLES.SUPER_ADMIN]), ctrl.recalculatePayment);

// ─── Client-facing routes (Web Portal) ────────────────────────────────────────
router.get('/my-payments/by-invoice/:invoiceId', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), async (req, res) => {
  req.customerId = req.user.customerId?._id || req.user.customerId;
  return ctrl.getClientPaymentByInvoice(req, res);
});

router.get('/my-payments', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), async (req, res) => {
  req.customerId = req.user.customerId?._id || req.user.customerId;
  return ctrl.getMyClientPayments(req, res);
});

router.get('/my-payments/:id', authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), async (req, res) => {
  req.customerId = req.user.customerId?._id || req.user.customerId;
  return ctrl.getClientPaymentById(req, res);
});

router.post('/my-payments/:id/pay', authorize([USER_ROLES.CENTRAL_ADMIN]), async (req, res) => {
  // Client confirms they've made payment (gateway integration placeholder)
  req.body.paymentReference = req.body.paymentReference || `PAY-${Date.now()}`;
  return ctrl.markClientPaid(req, res);
});

// ─── Vendor-facing routes (Vendor Portal) ─────────────────────────────────────
router.get('/my-settlements', authorize([USER_ROLES.VENDOR]), async (req, res) => {
  req.vendorId = req.user.vendorId;
  return ctrl.getMyVendorPayments(req, res);
});

module.exports = router;
