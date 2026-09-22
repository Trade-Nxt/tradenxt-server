require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
  console.log('✅ MongoDB connected');

  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    if (!col.collectionName.startsWith('system.')) {
      await col.drop().catch(e => { if (e.code !== 26) console.warn(`⚠ ${col.collectionName}: ${e.message}`); });
      console.log(`🗑  Dropped: ${col.collectionName}`);
    }
  }
  console.log('✅ All Collections Cleared');

  await User.create({
    email: 'admin@tradenxt.com',
    password: 'Admin@123',
    firstName: 'Super',
    lastName: 'Admin',
    role: 'super_admin',
    isActive: true
  });
  console.log('✅ Super admin recreated: admin@tradenxt.com / Admin@123');

  await mongoose.disconnect();
  process.exit(0);
};

run().catch(err => { console.error('❌', err); process.exit(1); });
