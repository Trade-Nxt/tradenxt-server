/**
 * Seed script — recreates the exact dev data every time.
 * Run: node scripts/seedMyData.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');

const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const Vendor = require('../src/models/Vendor');
const VendorMapping = require('../src/models/VendorMapping');
const InvoiceSetting = require('../src/models/InvoiceSetting');
const SavedAddress = require('../src/models/SavedAddress');

const run = async () => {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');

  // Clear
  await Promise.all([
    User.deleteMany({}),
    Customer.deleteMany({}),
    Category.deleteMany({}),
    Product.deleteMany({}),
    CustomerProductCatalog.deleteMany({}),
    Vendor.deleteMany({}),
    VendorMapping.deleteMany({}),
    InvoiceSetting.deleteMany({}),
    SavedAddress.deleteMany({})
  ]);
  console.log('🗑️  Cleared existing data');

  // --- Admin User ---
  const admin = await User.create({
    email: 'admin@tradenxt.com',
    password: 'password123',
    firstName: 'Super',
    lastName: 'Admin',
    phone: '9900000001',
    role: 'super_admin',
    userType: 'central_admin',
    isActive: true
  });

  // --- Customer (main_admin) ---
  const customer = await Customer.create({
    companyName: "Pranshu's Test Company",
    customerType: 'main_admin',
    contactDetails: {
      primaryContact: 'Pranshu',
      email: 'company@pranshu.com',
      phone: '9912636237',
      alternatePhone: ''
    },
    billToAddress: {
      addressLine1: '42, Sector 5, Industrial Area',
      addressLine2: '',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '42, Sector 5, Industrial Area',
      addressLine2: '',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      country: 'India'
    },
    settings: {
      accessModes: ['web'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      maxOrderValue: 1000000,
      autoApprovalLimit: 50000,
      byvEnabled: false
    },
    isActive: true
  });

  // --- Branch ---
  const branch = await Customer.create({
    companyName: 'Mumbai Branch',
    customerType: 'branch',
    parentCustomerId: customer._id,
    mainAdminId: customer._id,
    branchName: 'Mumbai Branch',
    contactDetails: {
      primaryContact: 'Akash',
      email: 'mumbaibranch@pranshu.com',
      phone: '9912636237'
    },
    billToAddress: {
      addressLine1: '30, Kalani Nagar',
      addressLine2: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400065',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '30, Kalani Nagar',
      addressLine2: '',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400065',
      country: 'India'
    },
    settings: {
      paymentTerms: 'net_30',
      approvalRequired: true
    },
    isActive: true
  });

  // --- Customer Users ---
  await User.create([
    {
      email: 'central@pranshu.com',
      password: 'password123',
      firstName: 'Central1',
      lastName: 'Pranshu',
      phone: '9900000002',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: customer._id,
      isActive: true
    },
    {
      email: 'branch@pranshu.com',
      password: 'password123',
      firstName: 'Branch1',
      lastName: 'Pranshu',
      phone: '9900000003',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: customer._id,
      branchId: branch._id,
      isActive: true
    },
    {
      email: 'branch2@pranshu.com',
      password: 'password123',
      firstName: 'Branch2',
      lastName: 'Pranshu',
      phone: '9900000004',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: customer._id,
      branchId: branch._id,
      isActive: true
    },
    {
      email: 'manvir@pranshu.com',
      password: 'password123',
      firstName: 'Manvir',
      lastName: 'Kaur',
      phone: '9900000005',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: customer._id,
      branchId: branch._id,
      isActive: true
    }
  ]);

  // --- Categories ---
  const [catCables, catSensors, catPumps, catSafety, catTools] = await Category.create([
    { categoryId: 'EL-0006', level1MainCategory: 'Electronics', level2SubCategory: 'Cables & Connectors', level3ProductType: 'Power Cables', hsnCode: '85444900' },
    { categoryId: 'EL-0007', level1MainCategory: 'Electronics', level2SubCategory: 'Sensors', level3ProductType: 'Temperature Sensors', hsnCode: '90258000' },
    { categoryId: 'IE-0006', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Pumps', level3ProductType: 'Centrifugal Pumps', hsnCode: '84137010' },
    { categoryId: 'SE-0006', level1MainCategory: 'Safety Equipment', level2SubCategory: 'PPE', level3ProductType: 'Safety Goggles', hsnCode: '90049000' },
    { categoryId: 'TH-0006', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Fasteners', level3ProductType: 'Hex Bolts', hsnCode: '73181500' }
  ]);

  // --- Products ---
  const products = await Product.create([
    {
      sku: 'PRD0001',
      name: 'HDMI Cable 2m',
      description: 'High-speed HDMI 2.1 cable with gold-plated connectors, supports 4K@120Hz and 8K@60Hz with eARC. Braided nylon jacket for durability.',
      categoryId: catCables._id,
      brand: 'Belkin',
      pricing: { basePrice: 350, mrp: 420, gstRate: 18, hsnCode: '85444900' },
      inventory: { unit: 'piece', packSize: 1, minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }
    },
    {
      sku: 'PRD0002',
      name: 'USB Data Cable Type-C',
      description: 'Fast charging 65W PD cable, 1.8m length.',
      categoryId: catCables._id,
      brand: 'Anker',
      pricing: { basePrice: 199, mrp: 249, gstRate: 18, hsnCode: '85444900' },
      inventory: { unit: 'piece', packSize: 1, minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }
    },
    {
      sku: 'PRD0003',
      name: 'Safety Helmet Yellow',
      description: 'ISI certified industrial safety helmet with adjustable ratchet suspension, ventilated design, and sweat-absorbing inner lining. Conforms to IS 2925 standards for use in construction, manufacturing, and heavy industry environments.',
      categoryId: catSafety._id,
      brand: 'Karam',
      pricing: { basePrice: 450, mrp: 550, gstRate: 18, hsnCode: '39262090' },
      inventory: { unit: 'piece', packSize: 1, minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }
    },
    {
      sku: 'PRD0004',
      name: 'Safety Gloves Nitrile (Pack of 12)',
      description: 'Powder-free nitrile gloves with textured fingertips for superior grip. Chemical and puncture resistant.',
      categoryId: catSafety._id,
      brand: '3M',
      pricing: { basePrice: 380, mrp: 450, gstRate: 18, hsnCode: '39262090' },
      inventory: { unit: 'pack', packSize: 12, packLabel: 'Pack', minOrderQty: 12, inStock: true, stockStatus: 'in_stock' }
    },
    {
      sku: 'PRD0005',
      name: 'Combination Spanner Set 8pc',
      description: 'Chrome vanadium steel spanner set (6mm–22mm) with mirror-polished finish and 15° offset ring end for tight spaces. Comes in a blow-mould carry case.',
      categoryId: catTools._id,
      brand: 'Stanley',
      pricing: { basePrice: 1200, mrp: 1499, gstRate: 18, hsnCode: '82041100' },
      inventory: { unit: 'set', packSize: 1, minOrderQty: 1, inStock: false, stockStatus: 'in_stock' }
    }
  ]);

  // --- Customer Product Catalog (both customer + branch get all products) ---
  const catalogEntries = [];
  for (const p of products) {
    catalogEntries.push(
      { customerId: customer._id, productId: p._id, customPrice: p.pricing.basePrice, isActive: true },
      { customerId: branch._id, productId: p._id, customPrice: p.pricing.basePrice, isActive: true }
    );
  }
  await CustomerProductCatalog.create(catalogEntries);


  // --- Vendor ---
  const vendor = await Vendor.create({
    vendorCode: 'VEN00001',
    companyName: 'Sharma Suppliers',
    gstin: 'PA12345678ABCDEF',
    pan: 'AQUPA5166F',
    contactPerson: {
      name: 'Akash',
      email: 'vendor@pranshu.com',
      phone: '9912378623'
    },
    secondaryContact: { phone: '', designation: '', email: '', name: '' },
    address: {
      addressLine1: '3000, Kalani Nagar',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452006',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: '3000, Kalani Nagar',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452006',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Sharma Industrial Supplies',
      accountNumber: '432423423434',
      ifscCode: 'SBIN0005943',
      bankName: 'State bank of India',
      accountType: 'current'
    },
    categories: [catCables._id, catSensors._id, catPumps._id, catSafety._id, catTools._id],
    paymentTerms: 'net_45',
    creditDays: 45,
    preferredDeliveryDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: customer._id,
    isActive: true,
    leadTimeDays: 7
  });

  // --- Vendor User ---
  await User.create({
    email: 'vendor@pranshu.com',
    password: 'password123',
    username: 'pranshus-ven0001',
    firstName: 'Akash',
    lastName: 'User',
    phone: '9912378623',
    role: 'vendor',
    userType: 'vendor',
    vendorId: vendor._id,
    vendorClientId: customer._id,
    isActive: true,
    passwordSetAt: new Date()
  });

  // --- Vendor Mapping ---
  await VendorMapping.create({
    vendorId: vendor._id,
    categories: [
      { categoryId: catCables._id, priority: 5, isActive: true },
      { categoryId: catSensors._id, priority: 5, isActive: true },
      { categoryId: catPumps._id, priority: 5, isActive: true },
      { categoryId: catSafety._id, priority: 5, isActive: true },
      { categoryId: catTools._id, priority: 5, isActive: true }
    ],
    serviceableLocations: { allIndia: true },
    isActive: true,
    leadTimeDays: 7
  });

  // --- Invoice Settings ---
  await InvoiceSetting.create({
    vendorId: vendor._id,
    customerId: customer._id,
    paymentTerms: 'Net 45',
    isActive: true
  });

  // --- Saved Address (default for branch checkout) ---
  await SavedAddress.create({
    branchId: branch._id,
    label: 'Home',
    addressLine1: '001, Kalani Nagar',
    addressLine2: '',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452006',
    country: 'India'
  });

  // --- Summary ---
  console.log('\n✅ Seed complete!\n');
  console.log(`  Customers: 1 main + 1 branch`);
  console.log(`  Categories: ${await Category.countDocuments()}`);
  console.log(`  Products: ${await Product.countDocuments()}`);
  console.log(`  Catalog entries: ${await CustomerProductCatalog.countDocuments()}`);
  console.log(`  Vendors: 1 (Sharma Suppliers)`);

  console.log(`  Users: ${await User.countDocuments()}`);
  console.log('\n🔐 All passwords: password123');
  console.log('   Admin: admin@tradenxt.com');
  console.log('   Central: central@pranshu.com');
  console.log('   Branch: branch@pranshu.com / branch2@pranshu.com / manvir@pranshu.com');
  console.log('   Vendor: vendor@pranshu.com (username: pranshus-ven0001)\n');

  await mongoose.disconnect();
};

run().catch(e => { console.error('❌', e); process.exit(1); });
