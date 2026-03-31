const express = require('express');
const {
  createOrder,
  getOrders,
  getOrder,
  approveOrder,
  rejectOrder,
  updateOrderStatus,
  assignVendor,
  uploadOrderDocument,
  cancelOrder,
  uploadDeliveryProof,
  validateCartItems
} = require('../controllers/orderController');
const { authenticate, authorize, hidePricingForBranchAdmin, filterBranchData, preventCrossBranchAccess } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { 
  validate, 
  orderCreateSchema,
  orderApprovalSchema,
  orderStatusUpdateSchema,
  vendorAssignmentSchema,
  orderCancelSchema
} = require('../middleware/validation');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Apply pricing filter middleware to all order routes
router.use(hidePricingForBranchAdmin);

// Apply branch data filtering for branch admins
router.use(filterBranchData);

// Prevent cross-branch access
router.use(preventCrossBranchAccess);

// Cart validation endpoint (before order creation)
router.post('/validate-cart', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  validateCartItems
);

// Order creation and management
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  validate(orderCreateSchema),
  createOrder
);

router.get('/', getOrders);

// Pending approval orders (must be before /:id route)
router.get('/pending-approval', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  async (req, res) => {
    try {
      const customerId = req.user.customerId;
      const userId = req.user._id;
      const userRole = req.user.role;
      const Order = require('../models/Order');
      
      let query = { status: 'pending_approval' };
      
      // Only filter by customerId for non-admin users
      if (customerId && userRole !== 'super_admin') {
        query.customerId = customerId;
      }
      
      const orders = await Order.find(query)
        .populate('customerId', 'companyName')
        .populate('placedBy', 'firstName lastName')
        .sort({ createdAt: -1 });
      
      // Filter orders to only show those where current user has a pending approval
      const filteredOrders = orders.filter(order => {
        // For super admin, only show orders where central_admin approval is done
        // and super_admin approval is still pending
        if (userRole === 'super_admin') {
          const centralAdminDone = !order.approvals.some(approval =>
            approval.approverRole === 'central_admin' && approval.status === 'pending'
          );
          const superAdminPending = order.approvals.some(approval =>
            approval.approverRole === 'super_admin' && approval.status === 'pending'
          );
          return centralAdminDone && superAdminPending;
        }
        
        // For central admin: show orders where
        // (a) approverId matches this user, OR
        // (b) approverRole is 'central_admin' and approverId is null (assigned to any central admin)
        if (userRole === 'central_admin') {
          return order.approvals.some(approval => 
            approval.status === 'pending' &&
            (
              (approval.approverId && approval.approverId.toString() === userId.toString()) ||
              (approval.approverRole === 'central_admin' && !approval.approverId)
            )
          );
        }
        
        return false;
      });
      
      res.json({ orders: filteredOrders });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

router.get('/:id', getOrder);

// Order approval workflow
router.post('/:id/approve', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(orderApprovalSchema),
  approveOrder
);

router.post('/:id/reject', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(orderApprovalSchema),
  rejectOrder
);

// Order status management
router.put('/:id/status', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  validate(orderStatusUpdateSchema),
  updateOrderStatus
);

// Vendor assignment (admin only for Phase 1)
router.post('/:id/assign-vendor', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  validate(vendorAssignmentSchema),
  assignVendor
);

// Document upload
router.post('/:id/documents', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  upload.single('document'),
  uploadOrderDocument
);

// Delivery proof upload
router.post('/:id/delivery-proof', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  upload.single('image'),
  uploadDeliveryProof
);

// Delivery proof retrieval
router.get('/:id/delivery-proof',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  async (req, res) => {
    try {
      const Order = require('../models/Order');
      const order = await Order.findById(req.params.id).select('deliveryProof status orderNumber');
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (!order.deliveryProof?.imageUrl) {
        return res.status(404).json({ error: 'No delivery proof uploaded for this order' });
      }
      res.json({ deliveryProof: order.deliveryProof });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Order cancellation
router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  validate(orderCancelSchema),
  cancelOrder
);

module.exports = router;