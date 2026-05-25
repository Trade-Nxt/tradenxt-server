const express = require('express');
const { authenticate } = require('../middleware/auth');
const { verifyRole } = require('../controllers/roleVerifyController');

const router = express.Router();

router.get('/verify-role', authenticate, verifyRole);

module.exports = router;
