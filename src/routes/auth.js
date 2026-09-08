const express = require('express');
const { login, refreshToken, logout, getMe, changePassword, updateProfile, uploadAvatar, getAvatarUploadUrl, confirmAvatar, cxoLogin, cognitoLogin, createAdminUser, deleteAdminUser, toggleAdminUser, listAdminUsers } = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, loginSchema } = require('../middleware/validation');
const { upload } = require('../services/s3Storage');
const { z } = require('zod');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
  cognitoAccessToken: z.string().min(1, 'Cognito access token is required')
});

router.post('/verify-access-code', async (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ valid: false })
  try {
    const valid = await verifyCode(code)
    res.json({ valid: !!valid })
  } catch {
    res.status(500).json({ valid: false })
  }
})

const verifyCode = async (code) => {
  const { timingSafeEqual } = require('crypto')
  let secret = 'TRADENXT-ADMIN-2026'
  try {
    const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager')
    const client = new SecretsManagerClient({ region: process.env.COGNITO_REGION || process.env.AWS_REGION || 'ap-south-1' })
    const result = await client.send(new GetSecretValueCommand({ SecretId: 'tradenxt/admin-access-code' }))
    if (result.SecretString) secret = result.SecretString
  } catch { /* fall back to hardcoded */ }
  return secret.length === code.length && timingSafeEqual(Buffer.from(secret), Buffer.from(code))
}

router.post('/admin-users/list', async (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ error: 'Access code required' })
  try {
    if (!await verifyCode(code)) return res.status(403).json({ error: 'Invalid access code' })
    return listAdminUsers(req, res)
  } catch {
    res.status(500).json({ error: 'Failed to list users' })
  }
})

router.delete('/admin-users/delete/:email', async (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ error: 'Access code required' })
  try {
    if (!await verifyCode(code)) return res.status(403).json({ error: 'Invalid access code' })
    return deleteAdminUser(req, res)
  } catch {
    res.status(500).json({ error: 'Failed to delete user' })
  }
})

router.post('/mongo-users/list', async (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ error: 'Access code required' })
  try {
    if (!await verifyCode(code)) return res.status(403).json({ error: 'Invalid access code' })
    return require('../controllers/authController').listMongoUsers(req, res)
  } catch {
    res.status(500).json({ error: 'Failed to list MongoDB users' })
  }
})

router.delete('/mongo-users/delete/:email', async (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ error: 'Access code required' })
  try {
    if (!await verifyCode(code)) return res.status(403).json({ error: 'Invalid access code' })
    return require('../controllers/authController').deleteMongoUser(req, res)
  } catch {
    res.status(500).json({ error: 'Failed to delete MongoDB user' })
  }
})

router.post('/cxo-login', cxoLogin);
router.post('/login', validate(loginSchema), login);
router.post('/cognito-login', authenticate, cognitoLogin);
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
router.post('/admin-users', createAdminUser); // guarded by BOOTSTRAP_SECRET in controller
router.delete('/admin-users/:email', authenticate, authorize(['super_admin']), deleteAdminUser);
router.patch('/admin-users/:email/toggle', authenticate, authorize(['super_admin']), toggleAdminUser);

module.exports = router;