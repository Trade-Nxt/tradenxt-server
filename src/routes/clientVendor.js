const express = require('express');
const { authenticate, authorize, requireBYVEnabled, blockBranchAdmin } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  onboardVendor,
  listMyVendors,
  getApprovalQueue,
  approveRequest,
  rejectRequest,
  setVendorPassword,
  getVendorCredentials,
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
router.get('/vendor/:id', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });
    res.json({ success: true, data: vendor });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});
router.post('/approve/:id', approveRequest);
router.post('/reject/:id', rejectRequest);
router.get('/:id/credentials', getVendorCredentials);
router.post('/:id/set-password', setVendorPassword);

module.exports = router;
