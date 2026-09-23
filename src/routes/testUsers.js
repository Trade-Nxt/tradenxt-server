const express = require('express');
const { getTestUsers, createTestUser, updateTestUser, deleteTestUser } = require('../controllers/testUserController');
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');

const router = express.Router({ mergeParams: true }); // mergeParams to access :customerId

// All test user routes are super_admin only — dashboard-exclusive, never accessible from web/vendor portals
router.use(authenticate);
router.use(authorize([USER_ROLES.SUPER_ADMIN]));

router.get('/',      getTestUsers);
router.post('/',     createTestUser);
router.put('/:id',   updateTestUser);
router.delete('/:id', deleteTestUser);

module.exports = router;
