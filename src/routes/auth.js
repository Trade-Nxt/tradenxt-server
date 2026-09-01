const express = require('express');
const { login, refreshToken, logout, getMe, changePassword, updateProfile, uploadAvatar, getAvatarUploadUrl, confirmAvatar, cxoLogin, createAdminUser, deleteAdminUser, toggleAdminUser, listAdminUsers } = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, loginSchema } = require('../middleware/validation');
const { upload } = require('../services/s3Storage');
const { z } = require('zod');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});

router.post('/login', validate(loginSchema), login);
router.post('/cxo-login', cxoLogin);
router.post('/admin/login', validate(loginSchema), require('../controllers/authController').adminLogin);
router.post('/refresh', refreshToken);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.post('/change-password', authenticate, validate(changePasswordSchema), changePassword);
router.put('/profile', authenticate, updateProfile);
router.post('/profile/avatar', authenticate, upload.single('avatar'), uploadAvatar);
router.get('/profile/avatar-upload-url', authenticate, getAvatarUploadUrl);
router.post('/profile/avatar-confirm', authenticate, confirmAvatar);

// Cognito admin user management — super_admin only
router.get('/admin-users', authenticate, authorize(['super_admin']), listAdminUsers);
router.post('/admin-users', createAdminUser); // bootstrap route — no auth, guarded by BOOTSTRAP_SECRET in controller
router.delete('/admin-users/:email', authenticate, authorize(['super_admin']), deleteAdminUser);
router.patch('/admin-users/:email/toggle', authenticate, authorize(['super_admin']), toggleAdminUser);

module.exports = router;