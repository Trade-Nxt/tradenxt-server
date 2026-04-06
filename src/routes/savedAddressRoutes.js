const express = require('express');
const router  = express.Router({ mergeParams: true }); // mergeParams to access :branchId from parent
const { authenticate, authorize, checkBranchAccess } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  getSavedAddresses,
  createSavedAddress,
  updateSavedAddress,
  deleteSavedAddress
} = require('../controllers/savedAddressController');

// All routes require authentication
router.use(authenticate);

// GET — branch_admin (own branch), central_admin, super_admin
router.get('/', checkBranchAccess, getSavedAddresses);

// POST — branch_admin (own branch), central_admin
router.post('/',
  authorize([USER_ROLES.BRANCH_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  checkBranchAccess,
  createSavedAddress
);

// PATCH — central_admin only
router.patch('/:addressId',
  authorize([USER_ROLES.CENTRAL_ADMIN]),
  updateSavedAddress
);

// DELETE — central_admin only
router.delete('/:addressId',
  authorize([USER_ROLES.CENTRAL_ADMIN]),
  deleteSavedAddress
);

module.exports = router;
