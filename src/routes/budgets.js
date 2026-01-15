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
  createBudgetEnhancementRequest,
  getBudgetEnhancementRequests,
  reviewBudgetEnhancementRequest
} = require('../controllers/budgetController');

// All routes require authentication
router.use(authenticate);

// Apply branch data filtering for branch admins
router.use(filterBranchData);

// Prevent cross-branch access
router.use(preventCrossBranchAccess);

// Central admin routes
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
  getBudgetOverview
);
router.put('/budgets/branch/:branchId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]), 
  updateBranchBudget
);

// Branch budget without branchId - gets from authenticated user
router.get('/budgets/branch', 
  authorize([USER_ROLES.BRANCH_ADMIN]), 
  async (req, res, next) => {
    // Extract branchId from authenticated user and add to params
    if (!req.user.branchId) {
      return res.status(400).json({ error: 'Branch ID not found for user' });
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
