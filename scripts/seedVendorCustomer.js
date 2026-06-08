require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');
const Customer = require('../src/models/Customer');
const User = require('../src/models/User');
const Vendor = require('../src/models/Vendor');
const VendorMapping = require('../src/models/VendorMapping');
const VendorRateCard = require('../src/models/VendorRateCard');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const ClientRateCard = require('../src/models/ClientRateCard');

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
  console.log('✅ MongoDB connected\n');

  // Get existing products & categories
  const products = await Product.find({ isActive: true });
  const categories = await Category.find({});
  if (products.length === 0) {
    console.error('❌ No products found. Run seedHousekeeping.js first.');
    process.exit(1);
  }
  console.log(`Found ${products.length} products, ${categories.length} categories\n`);

  // ═══════════════════════════════════════════════════════════════
  // CUSTOMER: CleanSpace Facilities Pvt Ltd
  // ═══════════════════════════════════════════════════════════════
  const customer = await Customer.create({
    companyName: 'CleanSpace Facilities Pvt Ltd',
    customerType: 'main_admin',
    gstNumber: '06AABCC1234D1ZP',
    gstin: '06AABCC1234D1ZP',
    gstTradeName: 'CleanSpace Facilities Pvt Ltd',
    panNumber: 'AABCC1234D',
    contactDetails: {
      primaryContact: 'Neha Kapoor',
      email: 'admin@cleanspace.in',
      phone: '+91-9810001000'
    },
    billToAddress: {
      addressLine1: '301, Tower B, Spaze i-Tech Park',
      addressLine2: 'Sector 49, Sohna Road',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122018',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '301, Tower B, Spaze i-Tech Park',
      addressLine2: 'Sector 49, Sohna Road',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122018',
      country: 'India'
    },
    addresses: {
      billing: {
        street: '301, Tower B, Spaze i-Tech Park, Sector 49',
        city: 'Gurgaon',
        state: 'Haryana',
        pincode: '122018',
        country: 'India'
      }
    },
    settings: {
      accessModes: ['web'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      maxOrderValue: 500000,
      autoApprovalLimit: 25000
    },
    isActive: true
  });
  console.log('✅ Created customer: CleanSpace Facilities Pvt Ltd');

  // Branch 1
  const branch1 = await Customer.create({
    companyName: 'CleanSpace - Gurgaon HQ',
    branchName: 'CleanSpace - Gurgaon HQ',
    branchCode: 'CSHQ',
    customerType: 'branch',
    parentCustomerId: customer._id,
    mainAdminId: customer._id,
    gstin: '06AABCC1234D1ZP',
    gstTradeName: 'CleanSpace Facilities Pvt Ltd',
    billToAddress: {
      addressLine1: '301, Tower B, Spaze i-Tech Park',
      addressLine2: 'Sector 49, Sohna Road',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122018',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '301, Tower B, Spaze i-Tech Park',
      addressLine2: 'Sector 49, Sohna Road',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122018',
      country: 'India'
    },
    contactDetails: {
      primaryContact: 'Neha Kapoor',
      email: 'gurgaon@cleanspace.in',
      phone: '+91-9810001001'
    },
    isActive: true
  });
  console.log('  ✅ Branch: CleanSpace - Gurgaon HQ');

  // Branch 2
  const branch2 = await Customer.create({
    companyName: 'CleanSpace - Noida Office',
    branchName: 'CleanSpace - Noida Office',
    branchCode: 'CSNO',
    customerType: 'branch',
    parentCustomerId: customer._id,
    mainAdminId: customer._id,
    gstin: '09AABCC1234D1ZQ',
    gstTradeName: 'CleanSpace Facilities Pvt Ltd',
    billToAddress: {
      addressLine1: 'A-45, Sector 62',
      addressLine2: 'Near Fortis Hospital',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: 'A-45, Sector 62',
      addressLine2: 'Near Fortis Hospital',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      country: 'India'
    },
    contactDetails: {
      primaryContact: 'Rahul Mehra',
      email: 'noida@cleanspace.in',
      phone: '+91-9810001002'
    },
    isActive: true
  });
  console.log('  ✅ Branch: CleanSpace - Noida Office');

  // Central Admin user
  const centralAdmin = await User.create({
    email: 'central1@cleanspace.in',
    password: 'password123',
    firstName: 'Neha',
    lastName: 'Kapoor',
    phone: '+91-9810001000',
    role: 'central_admin',
    userType: 'central_admin',
    customerId: customer._id,
    canApproveOrders: true,
    canCreateBranches: true,
    isActive: true
  });
  console.log('  ✅ Central Admin: central1@cleanspace.in / password123');

  // Branch Admin 1
  await User.create({
    email: 'branch1@cleanspace.in',
    password: 'password123',
    firstName: 'Amit',
    lastName: 'Verma',
    phone: '+91-9810001003',
    role: 'branch_admin',
    userType: 'branch_admin',
    customerId: customer._id,
    branchId: branch1._id,
    isActive: true
  });
  console.log('  ✅ Branch Admin: branch1@cleanspace.in / password123 (Gurgaon)');

  // Branch Admin 2
  await User.create({
    email: 'branch2@cleanspace.in',
    password: 'password123',
    firstName: 'Rahul',
    lastName: 'Mehra',
    phone: '+91-9810001004',
    role: 'branch_admin',
    userType: 'branch_admin',
    customerId: customer._id,
    branchId: branch2._id,
    isActive: true
  });
  console.log('  ✅ Branch Admin: branch2@cleanspace.in / password123 (Noida)');

  // ═══════════════════════════════════════════════════════════════
  // VENDOR: HygieneHub Supplies
  // ═══════════════════════════════════════════════════════════════
  const vendor = await Vendor.create({
    companyName: 'HygieneHub Supplies Pvt Ltd',
    gstin: '06AABCH5678E1ZR',
    pan: 'AABCH5678E',
    ownerType: 'tradenxt',
    contactPerson: {
      name: 'Rakesh Jain',
      email: 'rakesh@hygienehub.in',
      phone: '+91-9820002000',
      designation: 'Sales Manager'
    },
    address: {
      addressLine1: '12, Udyog Vihar Phase IV',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122015',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: 'Plot 45, IMT Manesar',
      city: 'Gurgaon',
      state: 'Haryana',
      pincode: '122051',
      country: 'India'
    },
    bankDetails: {
      accountName: 'HygieneHub Supplies Pvt Ltd',
      accountNumber: '50100012345678',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branch: 'Udyog Vihar',
      accountType: 'current'
    },
    categories: categories.map(c => c._id),
    serviceableCities: ['Gurgaon', 'Delhi', 'Noida', 'Faridabad', 'Ghaziabad'],
    serviceableStates: ['Haryana', 'Delhi', 'Uttar Pradesh'],
    performance: {
      totalOrders: 85,
      completedOrders: 80,
      cancelledOrders: 1,
      rejectedOrders: 4,
      averageRating: 4.4,
      onTimeDeliveryRate: 94,
      acceptanceRate: 96,
      slaComplianceRate: 92
    },
    leadTimeDays: 3,
    paymentTerms: 'Net 30',
    status: 'active',
    isActive: true,
    portalAccess: true
  });
  console.log('\n✅ Created vendor: HygieneHub Supplies Pvt Ltd');

  // Vendor user
  await User.create({
    username: 'tradenxt-ven0001',
    email: 'rakesh@hygienehub.in',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Rakesh',
    lastName: 'Jain',
    role: 'vendor',
    userType: 'vendor',
    vendorId: vendor._id,
    vendorClientId: null,
    isActive: true
  });
  console.log('  ✅ Vendor user: tradenxt-ven0001 / password123');

  // Vendor Mapping
  await VendorMapping.create({
    vendorId: vendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 8, isActive: true })),
    serviceableLocations: {
      cities: ['Gurgaon', 'Delhi', 'Noida', 'Faridabad', 'Ghaziabad'],
      states: ['Haryana', 'Delhi', 'Uttar Pradesh'],
      allIndia: false
    },
    capacity: { maxOrdersPerDay: 30, maxOrderValuePerDay: 500000 },
    minimumOrderValue: 500,
    leadTimeDays: 3,
    isActive: true
  });
  console.log('  ✅ Vendor mapping created');

  // ═══════════════════════════════════════════════════════════════
  // VENDOR RATE CARDS (20 products × 1 vendor × 1 customer)
  // ═══════════════════════════════════════════════════════════════
  console.log('\n💳 Creating vendor rate cards...');
  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  for (const product of products) {
    const vendorPrice = Math.floor(product.pricing.basePrice * (0.70 + Math.random() * 0.15));
    await VendorRateCard.create({
      vendorId: vendor._id,
      customerId: customer._id,
      productId: product._id,
      basePrice: vendorPrice,
      unit: product.inventory.unit || 'pcs',
      hsnCode: product.pricing.hsnCode,
      gstRate: 18,
      moq: 1,
      leadTimeDays: 3,
      validFrom: now,
      validTo: oneYearLater,
      approvalStatus: 'active',
      cityPricing: [
        { city: 'Gurgaon', state: 'Haryana', price: Math.floor(vendorPrice * 0.95) },
        { city: 'Noida', state: 'Uttar Pradesh', price: Math.floor(vendorPrice * 1.02) },
        { city: 'Delhi', state: 'Delhi', price: vendorPrice }
      ],
      bulkSlabs: [
        { minQty: 10, maxQty: 49, price: Math.floor(vendorPrice * 0.92) },
        { minQty: 50, maxQty: null, price: Math.floor(vendorPrice * 0.85) }
      ],
      notes: `Rate card for CleanSpace - ${product.name}`
    });
  }
  console.log(`✅ Created ${products.length} vendor rate cards (all active)`);

  // ═══════════════════════════════════════════════════════════════
  // CLIENT RATE CARDS (what customer pays — higher than vendor price)
  // ═══════════════════════════════════════════════════════════════
  console.log('\n💳 Creating client rate cards...');
  for (const product of products) {
    const clientPrice = Math.floor(product.pricing.basePrice * (0.90 + Math.random() * 0.10));
    await ClientRateCard.create({
      customerId: customer._id,
      productId: product._id,
      basePrice: clientPrice,
      unit: product.inventory.unit || 'pcs',
      hsnCode: product.pricing.hsnCode,
      gstRate: 18,
      moq: 1,
      leadTimeDays: 3,
      validFrom: now,
      validTo: oneYearLater,
      isActive: true,
      branchPricing: [
        { branchId: branch1._id, price: Math.floor(clientPrice * 0.97) },
        { branchId: branch2._id, price: Math.floor(clientPrice * 1.01) }
      ],
      bulkSlabs: [
        { minQty: 10, maxQty: 49, price: Math.floor(clientPrice * 0.93) },
        { minQty: 50, maxQty: null, price: Math.floor(clientPrice * 0.87) }
      ]
    });
  }
  console.log(`✅ Created ${products.length} client rate cards`);

  // ═══════════════════════════════════════════════════════════════
  // CUSTOMER PRODUCT CATALOG
  // ═══════════════════════════════════════════════════════════════
  const catalogEntries = products.map(p => ({
    customerId: customer._id,
    productId: p._id,
    customPrice: Math.floor(p.pricing.basePrice * 0.95),
    isActive: true
  }));
  await CustomerProductCatalog.insertMany(catalogEntries);
  console.log(`✅ Created ${catalogEntries.length} customer catalog entries`);

  // ═══════════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════════
  console.log('\n══════════════════════════════════════════════');
  console.log('📊 SEED SUMMARY');
  console.log('══════════════════════════════════════════════');
  console.log(`  Products:           ${products.length}`);
  console.log(`  Customer:           CleanSpace Facilities Pvt Ltd`);
  console.log(`  Branches:           2 (Gurgaon HQ, Noida Office)`);
  console.log(`  Vendor:             HygieneHub Supplies Pvt Ltd`);
  console.log(`  Vendor Rate Cards:  ${products.length}`);
  console.log(`  Client Rate Cards:  ${products.length}`);
  console.log('');
  console.log('🔑 LOGIN CREDENTIALS');
  console.log('──────────────────────────────────────────────');
  console.log('  Super Admin (dashboard):');
  console.log('    admin@tradenxt.com / Admin@123');
  console.log('');
  console.log('  Central Admin (web):');
  console.log('    central1@cleanspace.in / password123');
  console.log('');
  console.log('  Branch Admins (web):');
  console.log('    branch1@cleanspace.in / password123 (Gurgaon)');
  console.log('    branch2@cleanspace.in / password123 (Noida)');
  console.log('');
  console.log('  Vendor (vendor portal):');
  console.log('    username: tradenxt-ven0001 / password123');
  console.log('══════════════════════════════════════════════\n');

  await mongoose.disconnect();
  process.exit(0);
};

run().catch(err => { console.error('❌', err); process.exit(1); });
