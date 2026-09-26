const User = require('../models/User');
const { logger } = require('../middleware/errorHandler');

async function resolveOrderNotificationRecipients(order) {
  const placedByUser = await User.findById(order.placedBy).select('email userType customerId');

  if (!placedByUser) {
    logger.error('Order notification: placedBy user not found', { orderId: order._id });
    return { to: null, cc: [] };
  }

  if (placedByUser.userType === 'central_admin') {
    return { to: placedByUser.email, cc: [] };
  }

  if (placedByUser.userType === 'branch_admin') {
    const centralAdmin = await User.findOne({
      customerId: placedByUser.customerId,
      userType: 'central_admin',
    }).select('email');

    if (!centralAdmin) {
      logger.error('Order notification: no central_admin found for customerId', {
        orderId: order._id,
        branchAdminId: placedByUser._id,
        customerId: placedByUser.customerId,
      });
    }

    return {
      to: placedByUser.email,
      cc: centralAdmin ? [centralAdmin.email] : [],
    };
  }

  logger.error('Order notification: unexpected userType on placedBy user', {
    orderId: order._id,
    userType: placedByUser.userType,
  });
  return { to: null, cc: [] };
}

module.exports = { resolveOrderNotificationRecipients };
