const express = require('express');
const router = express.Router();
const { authenticate, authorize, isMainAdmin, canManageBranches } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const Customer = require('../models/Customer');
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
router.patch('/:id', canManageBranches, updateBranch);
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

      const user = await User.findOne({ _id: userId, branchId: id });
      if (!user) return res.status(404).json({ error: 'User not found' });

      const { firstName, lastName, phone, password } = req.body;
      if (firstName) user.firstName = firstName;
      if (lastName) user.lastName = lastName;
      if (phone) user.phone = phone;
      // Assign plain password — pre-save hook handles hashing
      if (password) user.password = password;

      await user.save();
      const u = user.toObject();
      delete u.password;
      res.json({ message: 'User updated successfully', user: u });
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

// Upload document for branch
router.post('/:id/documents',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  require('../services/s3Storage').upload.single('document'),
  async (req, res) => {
    try {
      const { uploadToS3 } = require('../services/s3Storage');
      const branch = await Customer.findOne({ _id: req.params.id, customerType: 'branch' });
      if (!branch) return res.status(404).json({ error: 'Branch not found' });
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

      const result = await uploadToS3(req.file, `branches/${branch.branchCode || branch._id}`);
      branch.documents = branch.documents || [];
      branch.documents = branch.documents.filter(d => d.type !== req.body.documentType);
      branch.documents.push({ type: req.body.documentType, fileName: result.fileName, filePath: result.filePath });
      await branch.save();
      res.json({ message: 'Document uploaded', document: branch.documents[branch.documents.length - 1] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

module.exports = router;
