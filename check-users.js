const mongoose = require('mongoose');
require('dotenv').config();

// User model (simplified)
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'customer', 'vendor'], default: 'customer' },
  name: String,
  isActive: { type: Boolean, default: true }
});

const User = mongoose.model('User', userSchema);

async function checkUsers() {
  try {
    console.log('🔍 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
    console.log('✅ Connected to database');

    // Check existing users
    const users = await User.find({}).select('email role name isActive');
    console.log('\n📋 Existing users:');
    console.log('Total users:', users.length);
    
    if (users.length > 0) {
      users.forEach((user, index) => {
        console.log(`${index + 1}. Email: ${user.email}, Role: ${user.role}, Name: ${user.name || 'N/A'}, Active: ${user.isActive}`);
      });
    } else {
      console.log('No users found in database');
    }

    // Check for admin user
    const adminUser = await User.findOne({ role: 'admin' });
    if (adminUser) {
      console.log('\n✅ Admin user exists:', adminUser.email);
    } else {
      console.log('\n❌ No admin user found');
    }

    // Check for customer user
    const customerUser = await User.findOne({ role: 'customer' });
    if (customerUser) {
      console.log('✅ Customer user exists:', customerUser.email);
    } else {
      console.log('❌ No customer user found');
    }

    await mongoose.connection.close();
    console.log('\n🔒 Connection closed');

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkUsers();