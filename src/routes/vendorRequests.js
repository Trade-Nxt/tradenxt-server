const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  createRequest,
  getRequests,
  getRequest,
  updateStatus,
  updateNotes,
} = require('../controllers/vendorRequestController');

// Public — no auth
router.post('/', createRequest);

// Admin auth required
router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/', getRequests);
router.get('/:id', getRequest);
router.patch('/:id/status', updateStatus);
router.patch('/:id/notes', updateNotes);

module.exports = router;
