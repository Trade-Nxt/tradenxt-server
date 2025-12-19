const express = require('express');
const router = express.Router();
const { authenticate, isMainAdmin, checkBranchAccess } = require('../middleware/auth');
const {
  allocateBranchBudget,
  getMainBudget,
  getBranchBudget,
  getBudgetOverview,
  updateBranchBudget
} = require('../controllers/budgetController');

// All routes require authentication
router.use(authenticate);

// Main admin routes
router.post('/budgets/allocate-branch', isMainAdmin, allocateBranchBudget);
router.get('/budgets/main', isMainAdmin, getMainBudget);
router.get('/budgets/overview', isMainAdmin, getBudgetOverview);
router.put('/budgets/branch/:branchId', isMainAdmin, updateBranchBudget);

// Branch budget (accessible by both main admin and branch users)
router.get('/budgets/branch/:branchId', checkBranchAccess, getBranchBudget);

module.exports = router;
