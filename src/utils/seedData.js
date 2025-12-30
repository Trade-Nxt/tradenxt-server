const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { logger } = require('../middleware/errorHandler');

const seedDefaultAdmin = async () => {
  try {
    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: 'admin@tradenxt.com' });
    
    if (existingAdmin) {
      logger.info('Default admin user already exists');
      return;
    }

    // Create default admin user
    const hashedPassword = await bcrypt.hash('TradeNXT@2024', 12);
    
    const adminUser = new User({
      firstName: 'TradeNXT',
      lastName: 'Admin',
      email: 'admin@tradenxt.com',
      password: hashedPassword,
      role: 'admin',
      userType: 'main_admin',
      canApproveOrders: true,
      canCreateBranches: true,
      isActive: true,
      emailVerified: true
    });

    await adminUser.save();
    logger.info('Default admin user created successfully');
    console.log('✅ Default admin user created:');
    console.log('   Email: admin@tradenxt.com');
    console.log('   Password: TradeNXT@2024');
    
  } catch (error) {
    logger.error('Error creating default admin user:', error);
    console.error('❌ Error creating default admin user:', error.message);
  }
};

module.exports = { seedDefaultAdmin };