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
  uploadDeliveryProof
} = require('../controllers/orderController');
const { authenticate, authorize } = require('../middleware/auth');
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

// Order creation and management
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.APPROVER, USER_ROLES.PURCHASER]),
  validate(orderCreateSchema),
  createOrder
);

router.get('/', getOrders);

// Pending approval orders (must be before /:id route)
router.get('/pending-approval', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.APPROVER]),
  async (req, res) => {
    try {
      const customerId = req.user.customerId;
      const userRole = req.user.role;
      const Order = require('../models/Order');
      
      let query = { status: 'pending_approval' };
      
      // Only filter by customerId for non-admin users
      if (customerId && userRole !== 'super_admin' && userRole !== 'ops_admin') {
        query.customerId = customerId;
      }
      
      const orders = await Order.find(query)
        .populate('customerId', 'companyName')
        .populate('placedBy', 'firstName lastName')
        .sort({ createdAt: -1 });
      
      res.json({ orders });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

router.get('/:id', getOrder);

// Order approval workflow
router.post('/:id/approve', 
  authorize([USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.APPROVER]),
  validate(orderApprovalSchema),
  approveOrder
);

router.post('/:id/reject', 
  authorize([USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.APPROVER]),
  validate(orderApprovalSchema),
  rejectOrder
);

// Order status management
router.put('/:id/status', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  validate(orderStatusUpdateSchema),
  updateOrderStatus
);

// Vendor assignment (admin only for Phase 1)
router.post('/:id/assign-vendor', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  validate(vendorAssignmentSchema),
  assignVendor
);

// Document upload
router.post('/:id/documents', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.PURCHASER]),
  upload.single('document'),
  uploadOrderDocument
);

// Delivery proof upload
router.post('/:id/delivery-proof', 
  authorize([USER_ROLES.CUSTOMER_ADMIN]),
  upload.single('image'),
  uploadDeliveryProof
);

// Order cancellation
router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN, USER_ROLES.APPROVER, USER_ROLES.PURCHASER]),
  validate(orderCancelSchema),
  cancelOrder
);

module.exports = router;