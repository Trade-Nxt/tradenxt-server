const express = require('express');
const router = express.Router();
const { authenticate, isMainAdmin, canManageBranches } = require('../middleware/auth');
const {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  createBranchUser
} = require('../controllers/branchController');

// All routes require authentication and main admin access
router.use(authenticate);
router.use(isMainAdmin);

// Branch CRUD
router.post('/customers/:customerId/branches', canManageBranches, createBranch);
router.get('/customers/:customerId/branches', getBranches);
router.get('/branches/:branchId', getBranchById);
router.put('/branches/:branchId', canManageBranches, updateBranch);
router.delete('/branches/:branchId', canManageBranches, deleteBranch);

// Branch user management
router.post('/branches/:branchId/users', canManageBranches, createBranchUser);

module.exports = router;
