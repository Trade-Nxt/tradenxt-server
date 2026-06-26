const express = require('express');
const router = express.Router();
const { authenticate, authorize, isMainAdmin, canManageBranches } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  createBranchUser
} = require('../controllers/branchController');

// All routes require authentication
router.use(authenticate);

// Get all branches
router.get('/', getBranches);

// Create branch
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  createBranch
);

// Customer-specific branch routes (handled by customers router)
// router.post('/customers/:customerId/branches', canManageBranches, createBranch);
// router.get('/customers/:customerId/branches', getBranches);

// Branch CRUD with consistent :id parameter
router.get('/:id', getBranchById);
router.put('/:id', canManageBranches, updateBranch);
router.delete('/:id', canManageBranches, deleteBranch);

// Branch user management
router.post('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  (req, res, next) => {
    console.log('Creating branch user with payload:', req.body);
    next();
  },
  createBranchUser
);

// Get branch users
router.get('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const User = require('../models/User');
      
      const users = await User.find({ 
        branchId: id,
        isActive: true 
      }).select('-password');

      // Map to consistent response format
      const mapped = users.map(u => ({
        _id: u._id,
        name: `${u.firstName} ${u.lastName}`,
        email: u.email,
        phone: u.phone,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt
      }));
      
      res.json({ users: mapped });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Update branch user
router.put('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  async (req, res) => {
    try {
      const { id, userId } = req.params;
      const User = require('../models/User');
      
      const user = await User.findOneAndUpdate(
        { _id: userId, branchId: id },
        req.body,
        { new: true, runValidators: true }
      ).select('-password');
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      res.json({ message: 'User updated successfully', user });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

// Delete branch user
router.delete('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  async (req, res) => {
    try {
      const { id, userId } = req.params;
      const User = require('../models/User');
      
      const user = await User.findOneAndDelete({ _id: userId, branchId: id });
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      res.json({ message: 'User deleted successfully' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

module.exports = router;
