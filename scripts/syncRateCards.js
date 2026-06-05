require('dotenv').config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt').then(async () => {
  const db = mongoose.connection.db;
  console.log('✅ Connected');

  const products = await db.collection('products').find({}, { projection: { _id: 1, name: 1, pricing: 1, inventory: 1 } }).toArray();
  const customers = await db.collection('customers').find({ customerType: 'main_admin' }, { projection: { _id: 1, companyName: 1 } }).toArray();
  const vendors = await db.collection('vendors').find({ status: 'active', isActive: true }, { projection: { _id: 1, companyName: 1, leadTimeDays: 1 } }).toArray();

  console.log(`Products: ${products.length}, Customers: ${customers.length}, Vendors: ${vendors.length}`);

  // ── 1. Ensure ALL products are in EVERY customer's catalog ──────
  console.log('\n📦 Syncing CustomerProductCatalog...');
  let catalogAdded = 0;
  for (const customer of customers) {
    for (const product of products) {
      const exists = await db.collection('customerproductcatalogs').findOne({
        customerId: customer._id,
        productId: product._id
      });
      if (!exists) {
        const basePrice = product.pricing?.basePrice || 1000;
        await db.collection('customerproductcatalogs').insertOne({
          customerId: customer._id,
          productId: product._id,
          customPrice: Math.floor(basePrice * (0.9 + Math.random() * 0.1)),
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        });
        catalogAdded++;
      }
    }
  }
  console.log(`✅ Added ${catalogAdded} missing catalog entries`);

  // ── 2. Create active rate cards for ALL products × ALL vendors × ALL customers ──
  console.log('\n💳 Creating rate cards for all products...');
  let rcAdded = 0;
  const validFrom = new Date();
  const validTo = new Date();
  validTo.setFullYear(validTo.getFullYear() + 1);

  for (const vendor of vendors) {
    for (const customer of customers) {
      for (const product of products) {
        const exists = await db.collection('vendorratecards').findOne({
          vendorId: vendor._id,
          customerId: customer._id,
          productId: product._id,
          approvalStatus: 'active'
        });
        if (!exists) {
          const basePrice = product.pricing?.basePrice || 1000;
          const vendorPrice = Math.floor(basePrice * (0.75 + Math.random() * 0.15));
          await db.collection('vendorratecards').insertOne({
            vendorId: vendor._id,
            customerId: customer._id,
            productId: product._id,
            basePrice: vendorPrice,
            unit: product.inventory?.unit || 'pcs',
            hsnCode: product.pricing?.hsnCode || '85444900',
            gstRate: product.pricing?.gstRate || 18,
            moq: 1,
            leadTimeDays: vendor.leadTimeDays || 7,
            validFrom,
            validTo,
            approvalStatus: 'active',
            cityPricing: [],
            bulkSlabs: [],
            notes: `Rate card for ${customer.companyName}`,
            createdAt: new Date(),
            updatedAt: new Date()
          });
          rcAdded++;
        }
      }
    }
  }
  console.log(`✅ Added ${rcAdded} new rate cards`);

  // ── 3. Summary ──────────────────────────────────────────────────
  const totalCatalog = await db.collection('customerproductcatalogs').countDocuments({ isActive: true });
  const totalRC = await db.collection('vendorratecards').countDocuments({ approvalStatus: 'active' });
  console.log(`\n📊 Final counts:`);
  console.log(`   Catalog entries: ${totalCatalog}`);
  console.log(`   Active rate cards: ${totalRC}`);

  process.exit(0);
}).catch(e => { console.error(e.message); process.exit(1); });
