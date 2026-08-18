const express = require('express');
const { getCXODashboard, getCXODashboardByHandle } = require('../controllers/cxoDashboardController');

const router = express.Router();

router.get('/by-handle/:clientHandle', getCXODashboardByHandle);
router.get('/:customerId', getCXODashboard);

module.exports = router;
