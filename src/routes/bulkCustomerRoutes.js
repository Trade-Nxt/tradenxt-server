const express = require('express');
const { authenticate } = require('../middleware/auth');
const { bulkCreateCustomers } = require('../controllers/bulkCustomerController');

const router = express.Router();

router.post('/bulk', authenticate, bulkCreateCustomers);

module.exports = router;
