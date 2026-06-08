const express = require('express');
const {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  addLocation,
  updateLocation,
  createUser,
  getCustomerUsers,
  updateCustomerUser,
  deleteCustomerUser,
  getOnboardingStatus,
  completeOnboardingStep,
  uploadDocument,
  toggleBYV
} = require('../controllers/customerController');
const {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch
} = require('../controllers/branchController');
const { authenticate, authorize, canManageBranches } = require('../middleware/auth');
const { upload } = require('../services/fileUpload');
const { 
  validate, 
  customerCreateSchema, 
  locationSchema, 
  userCreateForCustomerSchema,
  onboardingStepSchema 
} = require('../middleware/validation');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// Public route — no auth (for vendor onboarding form)
router.get('/public-list', async (req, res) => {
  try {
    const Customer = require('../models/Customer');
    const clients = await Customer.find({ customerType: 'main_admin' })
      .select('_id companyName isActive settings.byvEnabled')
      .sort({ companyName: 1 })
      .lean();
    const data = clients.map(c => ({ _id: c._id, companyName: c.companyName, isActive: c.isActive, byvEnabled: !!c.settings?.byvEnabled }));
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// All routes require authentication
router.use(authenticate);

// Customer CRUD
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  createCustomer
);

router.get('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  getCustomers
);

router.get('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getCustomer
);

router.put('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  updateCustomer
);

router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  deleteCustomer
);

// Location Management
router.post('/:id/locations', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(locationSchema),
  addLocation
);

router.put('/:id/locations/:locationId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(locationSchema),
  updateLocation
);

// User Management
router.get('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getCustomerUsers
);

router.post('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(userCreateForCustomerSchema),
  createUser
);

router.put('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  updateCustomerUser
);

router.delete('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  deleteCustomerUser
);

// Onboarding
router.get('/:id/onboarding', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getOnboardingStatus
);

router.post('/:id/onboarding/complete-step', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  validate(onboardingStepSchema),
  completeOnboardingStep
);

// Document Upload
router.post('/:id/documents', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  upload.single('document'),
  uploadDocument
);

// BYV toggle — Super Admin only
router.patch('/:id/byv', authorize([USER_ROLES.SUPER_ADMIN]), toggleBYV);

// Branch Management
router.get('/:id/branches', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  (req, res, next) => {
    // Set customerId from URL params for getBranches controller
    req.params.customerId = req.params.id;
    next();
  },
  getBranches
);

router.post('/:id/branches', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  canManageBranches,
  (req, res, next) => {
    // Set customerId from URL params for createBranch controller
    req.params.customerId = req.params.id;
    next();
  },
  createBranch
);

module.exports = router;