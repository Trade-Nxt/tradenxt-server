const express = require('express');
const router = express.Router();
const { authenticate, isCentralAdmin, canApproveOrders, checkBranchAccess } = require('../middleware/auth');
const {
  getPendingApprovalOrders,
  approveOrder,
  rejectOrder,
  getBranchOrders
} = require('../controllers/orderApprovalController');

// All routes require authentication
router.use('/orders', authenticate);

// Central admin routes
router.get('/orders/pending-approval', isCentralAdmin, getPendingApprovalOrders);
router.put('/orders/:orderId/approve', isCentralAdmin, canApproveOrders, approveOrder);
router.put('/orders/:orderId/reject', isCentralAdmin, canApproveOrders, rejectOrder);

// Branch orders (accessible by both main admin and branch users)
router.get('/orders/branch/:branchId', checkBranchAccess, getBranchOrders);

module.exports = router;
