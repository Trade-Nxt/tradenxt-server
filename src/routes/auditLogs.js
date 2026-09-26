const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { getAuditLogsHandler, getAuditClients } = require('../controllers/auditController');
const { USER_ROLES } = require('../config/constants');

const superAdminOnly = [authenticate, authorize([USER_ROLES.SUPER_ADMIN])];

router.get('/',        ...superAdminOnly, getAuditLogsHandler);
router.get('/clients', ...superAdminOnly, getAuditClients);

module.exports = router;
