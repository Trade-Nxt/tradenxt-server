const express = require('express');
const { authenticate, authorize, requireBYVEnabled, blockBranchAdmin } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  onboardVendor,
  listMyVendors,
  getApprovalQueue,
  approveRequest,
  rejectRequest,
} = require('../controllers/clientVendorController');

const router = express.Router();

// All BYV routes: must be authenticated + BYV enabled (live DB check) + not branch admin
router.use(authenticate);
router.use(authorize([USER_ROLES.CENTRAL_ADMIN]));
router.use(requireBYVEnabled);
router.use(blockBranchAdmin);

router.post('/onboard', onboardVendor);
router.get('/list', listMyVendors);
router.get('/approval-queue', getApprovalQueue);
router.post('/approve/:id', approveRequest);
router.post('/reject/:id', rejectRequest);

module.exports = router;
