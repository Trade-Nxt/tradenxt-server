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
  validateCartItems,
  quotePrice,
  uploadAdhocImage,
  approveQuote,
  exportOrdersExcel
} = require('../controllers/orderController');
const { authenticate, authorize, hidePricingForBranchAdmin, filterBranchData, preventCrossBranchAccess } = require('../middleware/auth');
const { upload } = require('../services/s3Storage');
const { 
  validate, 
  orderApprovalSchema,
  orderStatusUpdateSchema,
  vendorAssignmentSchema,
  orderCancelSchema,
  catalogueOrderSchema,
  adhocOrderSchema,
  quotePriceSchema,
  approveQuoteSchema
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

// Order creation — supports optional multipart/form-data for adhoc reference image
// Uses multer conditionally: only processes multipart requests, passes through JSON
const conditionalUpload = (req, res, next) => {
  if (req.is('multipart/form-data')) {
    return upload.single('referenceImage')(req, res, next);
  }
  next();
};

// Validate order body using the correct schema based on orderType
const validateOrderCreate = (req, res, next) => {
  const orderType = req.body?.orderType;
  try {
    // When sent via multipart/form-data, adhocDetails arrives as a JSON string
    if (orderType === 'adhoc' && typeof req.body.adhocDetails === 'string') {
      req.body.adhocDetails = JSON.parse(req.body.adhocDetails);
    }
    if (orderType === 'adhoc') {
      adhocOrderSchema.parse(req.body);
    } else {
      catalogueOrderSchema.parse(req.body);
    }
    next();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid adhocDetails JSON' });
    }
    const errors = error.errors.map(err => ({
      field: err.path.join('.'),
      message: err.message
    }));
    return res.status(400).json({ error: 'Validation failed', details: errors });
  }
};

router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  conditionalUpload,
  validateOrderCreate,
  createOrder
);

// Upload reference image for an existing ad-hoc order
router.post('/:id/adhoc-image',
  authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  upload.single('referenceImage'),
  uploadAdhocImage
);

router.get('/', getOrders);

// Excel export — super_admin only, must be before /:id
router.get('/export-excel',
  authorize([USER_ROLES.SUPER_ADMIN]),
  exportOrdersExcel
);

// Pending approval orders (must be before /:id route)
router.get('/pending-approval',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  async (req, res) => {
    try {
      const Order = require('../models/Order');
      const userRole = req.user.role || req.user.userType;
      const userId   = req.user._id;

      // Base query — all orders sitting in pending_approval state
      const query = {
        status: 'pending_approval',
        requiresApproval: true,
        approvalStatus: 'pending'
      };

      // Central admins only see orders for their own customer + branch scope
      if (userRole === 'central_admin' && req.user.customerId) {
        const cid = req.user.customerId._id || req.user.customerId;
        query.customerId = cid;
        // HQ central admin: only orders with branchId null (HQ-level)
        // Branch central admin: only orders with their branchId
        const userBranchId = req.user.branchId?._id || req.user.branchId || null;
        if (userBranchId) {
          query.branchId = userBranchId;
        } else {
          query.branchId = null;
        }
      }

      const orders = await Order.find(query)
        .populate('customerId', 'companyName')
        .populate('branchId',   'branchName branchCode')
        .populate('placedBy',   'firstName lastName email')
        .sort({ createdAt: -1 });

      // Role-aware filter on the approvals sub-array
      const filteredOrders = orders.filter(order => {
        if (!order.approvals || order.approvals.length === 0) {
          // No approvals array — show to any central/super admin
          return true;
        }

        return order.approvals.some(approval => {
          if (approval.status !== 'pending') return false;

          if (userRole === 'super_admin') {
            // Super admin sees everything pending
            return true;
          }

          if (userRole === 'central_admin') {
            // Show if:
            // (a) explicitly assigned to this user, OR
            // (b) assigned to any central_admin (approverId is null)
            return (
              approval.approverRole === 'central_admin' &&
              (
                !approval.approverId ||
                approval.approverId.toString() === userId.toString()
              )
            );
          }

          return false;
        });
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

// Quote final price for ad-hoc orders — super_admin only
router.patch('/:id/quote-price',
  authorize([USER_ROLES.SUPER_ADMIN]),
  validate(quotePriceSchema),
  quotePrice
);

// Approve or reject a quote — central_admin only
router.post('/:id/approve-quote',
  authorize([USER_ROLES.CENTRAL_ADMIN]),
  validate(approveQuoteSchema),
  approveQuote
);

// Order status management
router.put('/:id/status', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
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
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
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