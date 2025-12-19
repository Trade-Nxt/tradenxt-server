require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('../src/models/Customer');
const User = require('../src/models/User');
const Order = require('../src/models/Order');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected for migration...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const migrateData = async () => {
  try {
    console.log('Starting migration to branch system...\n');

    // 1. Update existing customers to main_admin type
    console.log('1. Updating existing customers...');
    const customerResult = await Customer.updateMany(
      { customerType: { $exists: false } },
      { 
        $set: { 
          customerType: 'main_admin',
          parentCustomerId: null,
          mainAdminId: null,
          branchCode: null,
          branchName: null
        } 
      }
    );
    console.log(`   ✓ Updated ${customerResult.modifiedCount} customers to main_admin type\n`);

    // 2. Update existing users to main_admin type
    console.log('2. Updating existing users...');
    const userResult = await User.updateMany(
      { userType: { $exists: false } },
      { 
        $set: { 
          userType: 'main_admin',
          branchId: null,
          canApproveOrders: false,
          canCreateBranches: false
        } 
      }
    );
    console.log(`   ✓ Updated ${userResult.modifiedCount} users to main_admin type\n`);

    // 3. Set canApproveOrders and canCreateBranches for customer admins
    console.log('3. Setting permissions for customer admins...');
    const adminPermResult = await User.updateMany(
      { role: 'customer_admin', userType: 'main_admin' },
      { 
        $set: { 
          canApproveOrders: true,
          canCreateBranches: true
        } 
      }
    );
    console.log(`   ✓ Updated ${adminPermResult.modifiedCount} customer admins with permissions\n`);

    // 4. Update existing orders
    console.log('4. Updating existing orders...');
    const orderResult = await Order.updateMany(
      { requiresApproval: { $exists: false } },
      { 
        $set: { 
          branchId: null,
          requiresApproval: false,
          approvalStatus: 'not_required',
          approvedBy: null,
          approvedAt: null,
          rejectionReason: null
        } 
      }
    );
    console.log(`   ✓ Updated ${orderResult.modifiedCount} orders with approval fields\n`);

    console.log('✅ Migration completed successfully!');
    
    // Display summary
    console.log('\n📊 Summary:');
    console.log(`   - Customers: ${customerResult.modifiedCount} updated`);
    console.log(`   - Users: ${userResult.modifiedCount} updated`);
    console.log(`   - Customer Admins: ${adminPermResult.modifiedCount} given permissions`);
    console.log(`   - Orders: ${orderResult.modifiedCount} updated`);

  } catch (error) {
    console.error('❌ Migration error:', error);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  migrateData();
});
