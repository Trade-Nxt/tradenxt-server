require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const createAdminUser = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB Connected...');

    const email = 'admin@tradenxt.com';
    const password = 'Admin@123';

    // Hash password with same rounds as model (12)
    const hashedPassword = await bcrypt.hash(password, 12);

    // Check if user exists
    const existingUser = await mongoose.connection.collection('users').findOne({ email });
    
    if (existingUser) {
      console.log('Admin user already exists. Resetting password...');
      await mongoose.connection.collection('users').updateOne(
        { email },
        { 
          $set: { 
            password: hashedPassword,
            loginAttempts: 0,
            isActive: true
          },
          $unset: { lockUntil: '' }
        }
      );
      console.log('✓ Password reset successfully');
    } else {
      await mongoose.connection.collection('users').insertOne({
        firstName: 'Admin',
        lastName: 'User',
        email,
        password: hashedPassword,
        role: 'super_admin',
        userType: 'main_admin',
        isActive: true,
        canApproveOrders: true,
        canCreateBranches: true,
        loginAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      console.log('✓ Admin user created successfully');
    }

    console.log('\n=== Admin Dashboard Credentials ===');
    console.log('Email:', email);
    console.log('Password:', password);
    console.log('===================================\n');

    mongoose.connection.close();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

createAdminUser();
