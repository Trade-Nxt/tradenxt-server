require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected for seeding...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const seedAdmin = async () => {
  try {
    // Clear existing admin users
    await User.deleteMany({ role: { $in: ['super_admin', 'ops_admin'] } });

    // Create Admin Users
    const adminUser = await User.create({
      email: 'admin@tradenxt.com',
      password: 'Admin123!',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin'
    });

    console.log('✅ Admin user created successfully!');
    console.log('Login: admin@tradenxt.com / Admin123!');

  } catch (error) {
    console.error('Error seeding admin:', error);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  seedAdmin();
});