const express = require('express');
const { login, refreshToken, logout, getMe, changePassword, updateProfile, uploadAvatar, getAvatarUploadUrl, confirmAvatar, cxoLogin } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validate, loginSchema } = require('../middleware/validation');
const { upload } = require('../services/s3Storage');
const { z } = require('zod');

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

module.exports = router;