const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const zohoController = require('../controllers/zohoController');

const adminOnly = [authenticate, authorize([USER_ROLES.SUPER_ADMIN])];

router.get('/sync-logs', ...adminOnly, zohoController.getSyncLogs);
router.get('/sync-logs/:id', ...adminOnly, zohoController.getSyncLogById);
router.get('/stats', ...adminOnly, zohoController.getSyncStats);
router.post('/trigger-sync', ...adminOnly, zohoController.triggerManualSync);

module.exports = router;
