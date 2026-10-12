const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  getAuditLogsHandler, getAuditClients,
  getMyAuditLogsHandler, getMyBranchesHandler
} = require('../controllers/auditController');
const { USER_ROLES } = require('../config/constants');

const superAdminOnly = [authenticate, authorize([USER_ROLES.SUPER_ADMIN])];
const centralAdminOnly = [authenticate, authorize([USER_ROLES.CENTRAL_ADMIN])];

// Dashboard (super admin)
router.get('/',        ...superAdminOnly, getAuditLogsHandler);
router.get('/clients', ...superAdminOnly, getAuditClients);

// Web portal (central_admin — scoped to their own company)
router.get('/my-logs',     ...centralAdminOnly, getMyAuditLogsHandler);
router.get('/my-branches', ...centralAdminOnly, getMyBranchesHandler);

module.exports = router;
