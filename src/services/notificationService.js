const Notification = require('../models/Notification');

/**
 * Send notification to users
 * @param {Object} notificationData - Notification data
 * @param {string} notificationData.userId - User ID (optional)
 * @param {string} notificationData.recipientRole - Recipient role (optional, defaults to 'super_admin')
 * @param {string} notificationData.type - Notification type
 * @param {string} notificationData.title - Notification title (optional)
 * @param {string} notificationData.message - Notification message
 * @param {Object} notificationData.data - Additional data (optional)
 * @param {string} notificationData.priority - Priority level (optional)
 */
exports.sendNotification = async (notificationData) => {
  try {
    const {
      userId,
      recipientRole = 'super_admin',
      recipientUserId = null,
      type,
      title,
      message,
      data,
      priority
    } = notificationData;

    const itemId = data?.orderId || data?.vendorOrderId || data?.vendorCatalogRequestId || null;
    const itemType = data?.orderId ? 'order'
      : data?.vendorOrderId ? 'vendor_order'
      : data?.vendorCatalogRequestId ? 'vendor_catalog_request'
      : null;

    const notification = new Notification({
      recipientRole,
      recipientUserId,
      type,
      title: title || null,
      message,
      itemId,
      itemType,
      isRead: false
    });

    await notification.save();

    return notification;
  } catch (error) {
    console.error('Error sending notification:', error);
    return null;
  }
};

/**
 * Get notifications for a user role
 */
exports.getNotifications = async (recipientRole, limit = 20) => {
  try {
    const notifications = await Notification.find({ recipientRole })
      .sort({ createdAt: -1 })
      .limit(limit);
    
    return notifications;
  } catch (error) {
    console.error('Error getting notifications:', error);
    return [];
  }
};

/**
 * Mark notification as read
 */
exports.markAsRead = async (notificationId) => {
  try {
    await Notification.findByIdAndUpdate(notificationId, { isRead: true });
    return true;
  } catch (error) {
    console.error('Error marking notification as read:', error);
    return false;
  }
};

/**
 * Mark all notifications as read for a role
 */
exports.markAllAsRead = async (recipientRole) => {
  try {
    await Notification.updateMany(
      { recipientRole, isRead: false },
      { isRead: true }
    );
    return true;
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    return false;
  }
};

/**
 * Get unread notification count
 */
exports.getUnreadCount = async (recipientRole) => {
  try {
    const count = await Notification.countDocuments({
      recipientRole,
      isRead: false
    });
    return count;
  } catch (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
};
