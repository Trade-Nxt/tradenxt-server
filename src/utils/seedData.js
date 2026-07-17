const User = require('../models/User');
const { logger } = require('../middleware/errorHandler');

const seedDefaultAdmin = async () => {
  try {
    // Seed super admin
    const existingAdmin = await User.findOne({ email: 'admin@tradenxt.com' });
    if (!existingAdmin) {
      await User.create({
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com',
        password: 'admin123',
        role: 'super_admin',
        userType: 'central_admin',
        canApproveOrders: true,
        canCreateBranches: true,
        isActive: true
      });
      console.log('\u2705 Default admin user created: admin@tradenxt.com / admin123');
    }


  } catch (error) {
    logger.error('Error creating default users:', error);
    console.error('\u274c Error creating default users:', error.message);
  }
};

module.exports = { seedDefaultAdmin };
