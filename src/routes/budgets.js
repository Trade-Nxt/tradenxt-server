const express = require('express');
const router = express.Router();
const { authenticate, checkBranchAccess, authorize } = require('../middleware/auth');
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
