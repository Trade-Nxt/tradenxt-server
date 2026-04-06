const express = require('express');
const { lookupHSN, searchHSN, getAllHSN, createHSN, updateHSN } = require('../controllers/hsnController');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/lookup', lookupHSN);
router.get('/search', searchHSN);
router.get('/', getAllHSN);
router.post('/', createHSN);
router.patch('/:id', updateHSN);

module.exports = router;
