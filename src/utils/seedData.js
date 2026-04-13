const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { logger } = require('../middleware/errorHandler');

const seedDefaultAdmin = async () => {
  try {
    // Seed super admin
    const existingAdmin = await User.findOne({ email: 'admin@tradenxt.com' });
    if (!existingAdmin) {
      const hashedPassword = await bcrypt.hash('admin123', 12);
      await new User({
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com',
        password: hashedPassword,
        role: 'super_admin',
        userType: 'central_admin',
        canApproveOrders: true,
        canCreateBranches: true,
        isActive: true,
        emailVerified: true
      }).save();
      console.log('✅ Default admin user created: admin@tradenxt.com / admin123');
    }

    // Seed default vendor user
    const existingVendor = await User.findOne({ email: 'vendor@tradenxt.com' });
    if (!existingVendor) {
      const hashedPassword = await bcrypt.hash('vendor123', 12);
      await new User({
        firstName: 'TradeNXT',
        lastName: 'Vendor',
        email: 'vendor@tradenxt.com',
        password: hashedPassword,
        role: 'vendor',
        userType: 'vendor',
        isActive: true,
        emailVerified: true
      }).save();
      console.log('✅ Default vendor user created: vendor@tradenxt.com / vendor123');
    }
  } catch (error) {
    logger.error('Error creating default users:', error);
    console.error('❌ Error creating default users:', error.message);
  }
};

module.exports = { seedDefaultAdmin };