const express = require('express');
const router = express.Router();
const { authenticate, checkBranchAccess, authorize, filterBranchData, preventCrossBranchAccess } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  allocateBranchBudget,
  getMainBudget,
  getBranchBudget,
  getBudgetOverview,
  updateBranchBudget,
  allocateHQBudget,
  getHQBudget,
  recalculateBudgets,
  createBudgetEnhancementRequest,
  getBudgetEnhancementRequests,
  reviewBudgetEnhancementRequest
} = require('../controllers/budgetController');

// All routes require authentication
router.use('/budgets', authenticate);
router.use('/budget-requests', authenticate);

// Apply branch data filtering for branch admins
router.use('/budgets', filterBranchData);
router.use('/budget-requests', filterBranchData);

// Prevent cross-branch access
router.use('/budgets', preventCrossBranchAccess);
router.use('/budget-requests', preventCrossBranchAccess);

// Middleware: block branch central admins (central_admin with a branchId)
const blockBranchCentralAdmin = (req, res, next) => {
  const isBranchCA = (req.user.role === 'central_admin' || req.user.userType === 'central_admin') && !!req.user.branchId;
  if (isBranchCA) {
    return res.status(403).json({ error: 'Access denied. Only HQ admins can perform this action.' });
  }
  next();
};

// Central admin routes
router.post('/budgets/allocate-hq', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  blockBranchCentralAdmin,
  allocateHQBudget
);
router.get('/budgets/hq', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  blockBranchCentralAdmin,
  getHQBudget
);
router.post('/budgets/allocate-branch', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), 
  allocateBranchBudget
);
router.get('/budgets/main', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), 
  getMainBudget
);
router.get('/budgets/overview', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  blockBranchCentralAdmin,
  getBudgetOverview
);
router.post('/budgets/recalculate', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  blockBranchCentralAdmin,
  recalculateBudgets
);
router.put('/budgets/branch/:branchId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), 
  updateBranchBudget
);

// Branch budget without branchId - gets from authenticated user
router.get('/budgets/branch', 
  authorize([USER_ROLES.BRANCH_ADMIN]), 
  async (req, res, next) => {
    // If user has no branchId, they are an HQ branch admin — return HQ budget
    if (!req.user.branchId) {
      return getHQBudget(req, res);
    }
    // Handle both populated and non-populated branchId
    req.params.branchId = req.user.branchId._id ? req.user.branchId._id.toString() : req.user.branchId.toString();
    next();
  },
  getBranchBudget
);

// Branch budget (accessible by both central admin and branch users)
router.get('/budgets/branch/:branchId', checkBranchAccess, getBranchBudget);

// Budget enhancement requests
router.post('/budget-requests', 
  authorize([USER_ROLES.BRANCH_ADMIN]), 
  createBudgetEnhancementRequest
);
router.get('/budget-requests', 
  authorize([USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]), 
  getBudgetEnhancementRequests
);
router.put('/budget-requests/:requestId/review', 
  authorize([USER_ROLES.CENTRAL_ADMIN]), 
  reviewBudgetEnhancementRequest
);

module.exports = router;
