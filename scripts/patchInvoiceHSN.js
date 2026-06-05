require('dotenv').config();
const mongoose = require('mongoose');
require('../src/models/Product');

mongoose.connect(process.env.MONGODB_URI || 'mongodb://mongodb:27017/tradenxt').then(async () => {
  const db = mongoose.connection.db;
  const invoices = await db.collection('invoices').find({}).toArray();
  console.log('Total invoices:', invoices.length);

  let fixed = 0;
  for (const inv of invoices) {
    const updatedItems = [];
    let changed = false;

    for (const invItem of inv.items) {
      if (invItem.hsnCode) {
        updatedItems.push(invItem);
        continue;
      }
      // Look up product by SKU to get hsnCode
      const prod = await db.collection('products').findOne(
        { sku: invItem.sku },
        { projection: { 'pricing.hsnCode': 1 } }
      );
      const hsnCode = prod?.pricing?.hsnCode || '';
      updatedItems.push({ ...invItem, hsnCode });
      if (hsnCode) {
        changed = true;
        console.log(`  ${invItem.name} (${invItem.sku}) -> HSN: ${hsnCode}`);
      }
    }

    if (changed) {
      await db.collection('invoices').updateOne(
        { _id: inv._id },
        { $set: { items: updatedItems } }
      );
      fixed++;
    }
  }

  console.log(`\nFixed ${fixed} invoices with HSN codes.`);

  // Verify
  const sample = await db.collection('invoices').findOne({});
  console.log('\nSample item after fix:', JSON.stringify(sample?.items?.[0], null, 2));
  process.exit(0);
}).catch(e => { console.error(e.message); process.exit(1); });
