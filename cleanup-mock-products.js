const mongoose = require('mongoose');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';

async function cleanup() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const db = mongoose.connection.db;

    // List all products first
    const products = await db.collection('products').find({}).toArray();
    console.log(`\nTotal products in DB: ${products.length}`);
    console.log('\n--- All Products ---');
    products.forEach(p => {
      console.log(`  ${p.name} | SKU: ${p.sku} | Created: ${p.createdAt} | CreatedBy: ${p.createdBy || 'seed'}`);
    });

    // Delete products that were seeded (no createdBy field or created by seed script)
    // Products added from admin dashboard will have a createdBy field with admin user ID
    const result = await db.collection('products').deleteMany({
      $or: [
        { createdBy: { $exists: false } },
        { createdBy: null }
      ]
    });

    console.log(`\n✅ Deleted ${result.deletedCount} seeded/mock products`);

    // Show remaining products
    const remaining = await db.collection('products').find({}).toArray();
    console.log(`\nRemaining products: ${remaining.length}`);
    remaining.forEach(p => {
      console.log(`  ✓ ${p.name} | SKU: ${p.sku}`);
    });

    await mongoose.disconnect();
    console.log('\nDone!');
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

cleanup();
