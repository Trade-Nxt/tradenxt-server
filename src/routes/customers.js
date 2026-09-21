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
  toggleBYV,
  uploadLogo
} = require('../controllers/customerController');
const { getChallanBranding, putChallanBranding, getChallanBrandingStatus } = require('../controllers/challanBrandingController');
const {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch
} = require('../controllers/branchController');
const { authenticate, authorize, canManageBranches } = require('../middleware/auth');
const { upload } = require('../services/s3Storage');
const { 
  validate, 
  customerCreateSchema, 
  locationSchema, 
  userCreateForCustomerSchema,
  onboardingStepSchema 
} = require('../middleware/validation');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// Self-service: any authenticated client user can get their own addresses
router.get('/my-addresses', authenticate, async (req, res) => {
  try {
    const Customer = require('../models/Customer');
    let customerId;
    // Branch users: get address from their branch record
    if (req.user.branchId) {
      customerId = req.user.branchId._id || req.user.branchId;
    } else {
      customerId = req.user.customerId?._id || req.user.customerId;
    }
    if (!customerId) return res.status(404).json({ error: 'No customer found' });
    const customer = await Customer.findById(customerId).select('billToAddress shipToAddress');
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json({ success: true, billToAddress: customer.billToAddress, shipToAddress: customer.shipToAddress });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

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

// Self-service: branding status — must be before /:id to avoid ObjectId cast error
router.get('/my-branding-status', async (req, res) => {
  try {
    const ChallanBrandingProfile = require('../models/ChallanBrandingProfile');
    const rawCid = req.user.customerId;
    const customerId = (rawCid?._id ?? rawCid)?.toString() || null;
    if (!customerId) return res.json({ useCustomBranding: false });
    const profile = await ChallanBrandingProfile.findOne({ customerId }).select('useCustomBranding').lean();
    res.json({ useCustomBranding: profile?.useCustomBranding === true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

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

// Challan white-label branding — must be before generic /:id sub-routes
router.get('/:customerId/challan-branding',
  authorize([USER_ROLES.SUPER_ADMIN]),
  getChallanBranding
);
router.put('/:customerId/challan-branding',
  authorize([USER_ROLES.SUPER_ADMIN]),
  upload.single('logo'),
  putChallanBranding
);
router.get('/:customerId/challan-branding-status',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN, USER_ROLES.BRANCH_ADMIN]),
  getChallanBrandingStatus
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

// Logo upload
router.post('/:id/logo',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  upload.single('logo'),
  uploadLogo
);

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