const express = require('express');
const {
  autoAssignVendor,
  manualAssignVendor,
  getEligibleVendors,
  splitOrder,
  checkVendorCapacity
} = require('../controllers/routingController');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Super admin only routes
router.post('/auto-assign/:orderId', 
  authorize([USER_ROLES.SUPER_ADMIN]), 
  autoAssignVendor
);

router.post('/manual-assign/:orderId', 
  authorize([USER_ROLES.SUPER_ADMIN]), 
  manualAssignVendor
);

router.get('/eligible-vendors/:orderId', 
  authorize([USER_ROLES.SUPER_ADMIN]), 
  getEligibleVendors
);

router.post('/split-order/:orderId', 
  authorize([USER_ROLES.SUPER_ADMIN]), 
  splitOrder
);

router.get('/vendor-capacity/:vendorId', 
  authorize([USER_ROLES.SUPER_ADMIN]), 
  checkVendorCapacity
);

module.exports = router;
