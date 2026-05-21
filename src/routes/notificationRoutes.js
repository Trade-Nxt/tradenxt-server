const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Notification = require('../models/Notification');

// GET /api/v1/notifications — fetch notifications for the logged-in user's role
router.get('/', authenticate, async (req, res) => {
  try {
    const role = req.user.role || req.user.userType;
    // For central_admin: show notifications targeted to them specifically OR broadcast to their role (recipientUserId null)
    const query = role === 'central_admin'
      ? { recipientRole: role, $or: [{ recipientUserId: req.user._id }, { recipientUserId: null }] }
      : { recipientRole: role };
    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ notifications });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/notifications/:id/read — mark a single notification as read
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { isRead: true });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/notifications/read-all — mark all as read for this role
router.patch('/read-all', authenticate, async (req, res) => {
  try {
    const role = req.user.role || req.user.userType;
    const query = role === 'central_admin'
      ? { recipientRole: role, isRead: false, $or: [{ recipientUserId: req.user._id }, { recipientUserId: null }] }
      : { recipientRole: role, isRead: false };
    await Notification.updateMany(query, { isRead: true });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
