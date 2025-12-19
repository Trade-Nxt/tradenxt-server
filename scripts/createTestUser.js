require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const createTestUser = async () => {
  try {
    // Check if user already exists
    const existingUser = await User.findOne({ email: 'test-user@gmail.com' });
    
    if (existingUser) {
      console.log('✓ Test user already exists: test-user@gmail.com');
      
      // Find their customer
      const customer = await Customer.findById(existingUser.customerId);
      if (customer) {
        console.log(`✓ Customer: ${customer.companyName} (${customer.customerCode})`);
      }
      
      mongoose.connection.close();
      return;
    }

    // Find an existing customer or create one
    let customer = await Customer.findOne({ customerType: 'main_admin' });
    
    if (!customer) {
      console.log('Creating test customer...');
      customer = await Customer.create({
        companyName: 'Test Company',
        customerType: 'main_admin',
        contactDetails: {
          primaryContact: 'Test User',
          email: 'test-user@gmail.com',
          phone: '9999999999'
        },
        addresses: {
          billing: {
            street: 'Test Street',
            city: 'Test City',
            state: 'Test State',
            pincode: '123456',
            country: 'India'
          }
        },
        isActive: true
      });
      console.log(`✓ Created customer: ${customer.companyName}`);
    }

    // Create test user
    const user = await User.create({
      email: 'test-user@gmail.com',
      password: 'Test123!',
      firstName: 'Test',
      lastName: 'User',
      phone: '9999999999',
      role: 'customer_admin',
      userType: 'main_admin',
      customerId: customer._id,
      branchId: null,
      canApproveOrders: true,
      canCreateBranches: true,
      isActive: true
    });

    console.log('\n✅ Test user created successfully!');
    console.log('\n🔑 Login Credentials:');
    console.log('   Email: test-user@gmail.com');
    console.log('   Password: Test123!');
    console.log(`   Customer: ${customer.companyName} (${customer.customerCode})`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  createTestUser();
});
