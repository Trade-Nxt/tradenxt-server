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
  uploadDocument
} = require('../controllers/customerController');
const { authenticate, authorize } = require('../middleware/auth');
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
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  getCustomer
);

router.put('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  updateCustomer
);

router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  deleteCustomer
);

// Location Management
router.post('/:id/locations', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  validate(locationSchema),
  addLocation
);

router.put('/:id/locations/:locationId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  validate(locationSchema),
  updateLocation
);

// User Management
router.get('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  getCustomerUsers
);

router.post('/:id/users', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  validate(userCreateForCustomerSchema),
  createUser
);

router.put('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  updateCustomerUser
);

router.delete('/:id/users/:userId', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  deleteCustomerUser
);

// Onboarding
router.get('/:id/onboarding', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  getOnboardingStatus
);

router.post('/:id/onboarding/complete-step', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  validate(onboardingStepSchema),
  completeOnboardingStep
);

// Document Upload
router.post('/:id/documents', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN, USER_ROLES.CUSTOMER_ADMIN]),
  upload.single('document'),
  uploadDocument
);

module.exports = router;