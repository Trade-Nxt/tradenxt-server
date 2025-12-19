const express = require('express');
const router = express.Router();
const { authenticate, isMainAdmin, canApproveOrders, checkBranchAccess } = require('../middleware/auth');
const {
  getPendingApprovalOrders,
  approveOrder,
  rejectOrder,
  getBranchOrders
} = require('../controllers/orderApprovalController');

// All routes require authentication
router.use(authenticate);

// Main admin routes
router.get('/orders/pending-approval', isMainAdmin, getPendingApprovalOrders);
router.put('/orders/:orderId/approve', isMainAdmin, canApproveOrders, approveOrder);
router.put('/orders/:orderId/reject', isMainAdmin, canApproveOrders, rejectOrder);

// Branch orders (accessible by both main admin and branch users)
router.get('/orders/branch/:branchId', checkBranchAccess, getBranchOrders);

module.exports = router;
