const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  chatEndpoint,
  resetEndpoint,
  healthEndpoint,
  listConversationsEndpoint,
  getConversationEndpoint,
  deleteConversationEndpoint,
  renameConversationEndpoint
} = require('./chatController');

// Stricter rate limit for chat (Bedrock is expensive) — keyed per authenticated user
const chatLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 15, // 15 messages per minute per user
  keyGenerator: (req) => {
    const id = req.user?.id || req.user?._id;
    return id ? id.toString() : req.ip;
  },
  message: { error: 'Too many messages. Please wait a moment.' }
});

router.post('/chat', authenticate, chatLimiter, chatEndpoint);
router.post('/chat/reset', authenticate, resetEndpoint);
router.get('/conversations', authenticate, listConversationsEndpoint);
router.get('/conversations/:id', authenticate, getConversationEndpoint);
router.delete('/conversations/:id', authenticate, deleteConversationEndpoint);
router.patch('/conversations/:id', authenticate, renameConversationEndpoint);
router.get('/health', healthEndpoint);

module.exports = router;
