const User = require('../models/User');

const verifyRole = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId)
      .select('role isActive firstName lastName email customerId userType')
      .populate('customerId', 'companyName isActive');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    if (user.isActive === false) {
      return res.status(401).json({
        success: false,
        error: 'Account is inactive',
        code: 'ACCOUNT_INACTIVE'
      });
    }

    if (typeof user.isLocked === 'function' && user.isLocked()) {
      return res.status(401).json({
        success: false,
        error: 'Account is temporarily locked',
        code: 'ACCOUNT_LOCKED'
      });
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        userType: user.userType,
        customerId: user.customerId?._id || user.customerId,
        companyName: user.customerId?.companyName || null,
        isActive: user.isActive
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Role verification failed',
      code: 'VERIFICATION_ERROR'
    });
  }
};

module.exports = { verifyRole };
