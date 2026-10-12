/**
 * Seed script — recreates the exact live data (with orders, invoices, payments).
 * Run: node scripts/seedFullData.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

if (process.env.NODE_ENV === 'production') {
  console.error('❌ Seed script is blocked in production. Exiting.');
  process.exit(1);
}

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const Vendor = require('../src/models/Vendor');
const VendorMapping = require('../src/models/VendorMapping');
const InvoiceSetting = require('../src/models/InvoiceSetting');
const EscrowWallet = require('../src/models/EscrowWallet');
const Budget = require('../src/models/Budget');

const run = async () => {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');

  await Promise.all([User.deleteMany({}), Customer.deleteMany({}), Category.deleteMany({}), Product.deleteMany({}), CustomerProductCatalog.deleteMany({}), Vendor.deleteMany({}), VendorMapping.deleteMany({}), InvoiceSetting.deleteMany({}), EscrowWallet.deleteMany({}), Budget.deleteMany({})]);
  console.log('🗑️  Cleared existing data');

  // ══════════════════════════════════════════════════════════════════════════
  // CATEGORIES (10)
  // ══════════════════════════════════════════════════════════════════════════

  const categories = await Category.create([
    { categoryId: 'OF-00000001', level1MainCategory: 'Office Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Pens & Markers', hsnCode: '96081000' },
    { categoryId: 'OF-00000002', level1MainCategory: 'Office Supplies', level2SubCategory: 'Paper Products', level3ProductType: 'Copier Paper & Notebooks', hsnCode: '48201000' },
    { categoryId: 'IT-00000001', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Peripherals', level3ProductType: 'Keyboards & Mice', hsnCode: '84716060' },
    { categoryId: 'IT-00000002', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Storage Devices', level3ProductType: 'USB Drives & SSDs', hsnCode: '84717020' },
    { categoryId: 'FN-00000001', level1MainCategory: 'Furniture', level2SubCategory: 'Seating', level3ProductType: 'Office Chairs', hsnCode: '94013000' },
    { categoryId: 'FN-00000002', level1MainCategory: 'Furniture', level2SubCategory: 'Desks & Tables', level3ProductType: 'Work Desks', hsnCode: '94033000' },
    { categoryId: 'CL-00000001', level1MainCategory: 'Cleaning & Hygiene', level2SubCategory: 'Cleaning Agents', level3ProductType: 'Surface Cleaners', hsnCode: '34022000' },
    { categoryId: 'CL-00000002', level1MainCategory: 'Cleaning & Hygiene', level2SubCategory: 'Disposables', level3ProductType: 'Tissue & Wipes', hsnCode: '48182000' },
    { categoryId: 'PK-00000001', level1MainCategory: 'Packaging', level2SubCategory: 'Tapes & Adhesives', level3ProductType: 'Packaging Tapes', hsnCode: '39191000' },
    { categoryId: 'SF-00000001', level1MainCategory: 'Safety & PPE', level2SubCategory: 'Hand Protection', level3ProductType: 'Gloves', hsnCode: '40151900' }
  ]);

  console.log(`📂 Categories: ${categories.length}`);

  // Helper to find category _id by categoryId
  const catId = (code) => categories.find(c => c.categoryId === code)._id;

  // ══════════════════════════════════════════════════════════════════════════
  // PRODUCTS (50) — batch 1 of 5 (products 1–10)
  // ══════════════════════════════════════════════════════════════════════════

  const products = await Product.create([
    { sku: 'PRD00000001', name: 'Cello Butterflow Ball Pen (Blue) - Pack of 10', categoryId: catId('OF-00000001'), brand: 'Cello', pricing: { basePrice: 120, mrp: 150, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 10, packLabel: '10 Pens', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000002', name: 'Pilot V7 Hi-Tecpoint Pen (Black)', categoryId: catId('OF-00000001'), brand: 'Pilot', pricing: { basePrice: 85, mrp: 100, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000003', name: 'Camlin Permanent Marker (Black) - Pack of 5', categoryId: catId('OF-00000001'), brand: 'Camlin', pricing: { basePrice: 175, mrp: 200, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 5, packLabel: '5 Markers', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000004', name: 'JK Copier A4 Paper 75 GSM (500 Sheets)', categoryId: catId('OF-00000002'), brand: 'JK Paper', pricing: { basePrice: 310, mrp: 375, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 Sheets', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000005', name: 'Classmate Spiral Notebook 200 Pages (Single Line)', categoryId: catId('OF-00000002'), brand: 'Classmate', pricing: { basePrice: 65, mrp: 80, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'piece', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000006', name: 'Logitech MK270 Wireless Keyboard & Mouse Combo', categoryId: catId('IT-00000001'), brand: 'Logitech', pricing: { basePrice: 1595, mrp: 1995, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000007', name: 'HP Wired USB Keyboard KM100', categoryId: catId('IT-00000001'), brand: 'HP', pricing: { basePrice: 450, mrp: 599, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000008', name: 'Logitech M235 Wireless Mouse', categoryId: catId('IT-00000001'), brand: 'Logitech', pricing: { basePrice: 895, mrp: 1095, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000009', name: 'SanDisk Ultra 64GB USB 3.0 Flash Drive', categoryId: catId('IT-00000002'), brand: 'SanDisk', pricing: { basePrice: 420, mrp: 550, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000010', name: 'Samsung 870 EVO 500GB SATA SSD', categoryId: catId('IT-00000002'), brand: 'Samsung', pricing: { basePrice: 3200, mrp: 3999, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 11–20 (Furniture + Cleaning)
  const products2 = await Product.create([
    { sku: 'PRD00000011', name: 'Green Soul Jupiter Superb Office Chair (Black)', categoryId: catId('FN-00000001'), brand: 'Green Soul', pricing: { basePrice: 8999, mrp: 12999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000012', name: 'INNOWIN Jazz Ergonomic Mesh Chair', categoryId: catId('FN-00000001'), brand: 'INNOWIN', pricing: { basePrice: 6500, mrp: 7999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000013', name: 'Nilkamal Scoop Mid-Back Visitor Chair', categoryId: catId('FN-00000001'), brand: 'Nilkamal', pricing: { basePrice: 3200, mrp: 3999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000014', name: 'Featherlite Optima 1500mm Office Desk (Walnut)', categoryId: catId('FN-00000002'), brand: 'Featherlite', pricing: { basePrice: 11500, mrp: 14500, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000015', name: 'Godrej Interio Caliber 1200mm Work Desk', categoryId: catId('FN-00000002'), brand: 'Godrej Interio', pricing: { basePrice: 8750, mrp: 10999, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000016', name: 'Lizol Disinfectant Surface Cleaner (Pine) 2L', categoryId: catId('CL-00000001'), brand: 'Lizol', pricing: { basePrice: 285, mrp: 340, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000017', name: 'Harpic Bathroom Cleaner (Lemon) 1L', categoryId: catId('CL-00000001'), brand: 'Harpic', pricing: { basePrice: 155, mrp: 189, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000018', name: 'Colin Glass & Surface Cleaner 500ml', categoryId: catId('CL-00000001'), brand: 'Colin', pricing: { basePrice: 95, mrp: 120, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000019', name: 'Kleenex Facial Tissue Box (200 Pulls)', categoryId: catId('CL-00000002'), brand: 'Kleenex', pricing: { basePrice: 175, mrp: 210, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'box', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000020', name: 'Scotch-Brite Disinfecting Wipes (Pack of 75)', categoryId: catId('CL-00000002'), brand: 'Scotch-Brite', pricing: { basePrice: 220, mrp: 275, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 75, packLabel: '75 Wipes', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 21–30 (Packaging + Safety + more Office/IT)
  const products3 = await Product.create([
    { sku: 'PRD00000021', name: 'BOPP Self-Adhesive Packaging Tape 48mm x 65m (Brown)', categoryId: catId('PK-00000001'), brand: 'Superfix', pricing: { basePrice: 42, mrp: 55, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'roll', minOrderQty: 12, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000022', name: '3M Scotch Heavy Duty Shipping Tape 50mm x 50m', categoryId: catId('PK-00000001'), brand: '3M', pricing: { basePrice: 135, mrp: 165, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'roll', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000023', name: 'Wonder Cello Tape Transparent 18mm x 30m (Pack of 8)', categoryId: catId('PK-00000001'), brand: 'Wonder', pricing: { basePrice: 110, mrp: 140, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'pack', packSize: 8, packLabel: '8 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000024', name: 'Karam HS-01 Latex Examination Gloves (Box of 100)', categoryId: catId('SF-00000001'), brand: 'Karam', pricing: { basePrice: 380, mrp: 450, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'box', packSize: 100, packLabel: '100 Gloves', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000025', name: 'Honeywell Nitrile Disposable Gloves (Box of 100)', categoryId: catId('SF-00000001'), brand: 'Honeywell', pricing: { basePrice: 520, mrp: 650, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'box', packSize: 100, packLabel: '100 Gloves', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000026', name: 'Ansell HyFlex Cut-Resistant Gloves (Pair)', categoryId: catId('SF-00000001'), brand: 'Ansell', pricing: { basePrice: 340, mrp: 420, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pair', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000027', name: 'Faber-Castell Highlighter Set (6 Colors)', categoryId: catId('OF-00000001'), brand: 'Faber-Castell', pricing: { basePrice: 195, mrp: 240, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'set', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000028', name: 'Luxor White Board Marker (Pack of 10 - Assorted)', categoryId: catId('OF-00000001'), brand: 'Luxor', pricing: { basePrice: 250, mrp: 300, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 10, packLabel: '10 Markers', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000029', name: 'ASUS Marshmallow Wireless Keyboard KW100', categoryId: catId('IT-00000001'), brand: 'ASUS', pricing: { basePrice: 2499, mrp: 2999, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000030', name: 'Kingston DataTraveler 128GB USB 3.2 Flash Drive', categoryId: catId('IT-00000002'), brand: 'Kingston', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 31–40 (mixed categories)
  const products4 = await Product.create([
    { sku: 'PRD00000031', name: 'Crucial BX500 1TB SATA SSD', categoryId: catId('IT-00000002'), brand: 'Crucial', pricing: { basePrice: 4800, mrp: 5699, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000032', name: 'Double A A4 Paper 80 GSM (500 Sheets)', categoryId: catId('OF-00000002'), brand: 'Double A', pricing: { basePrice: 350, mrp: 420, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 Sheets', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000033', name: 'Sundaram A4 Ruled Register 200 Pages', categoryId: catId('OF-00000002'), brand: 'Sundaram', pricing: { basePrice: 95, mrp: 120, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000034', name: 'Wipro Furniture Adjustable Standing Desk 1400mm', categoryId: catId('FN-00000002'), brand: 'Wipro Furniture', pricing: { basePrice: 18500, mrp: 22999, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000035', name: 'Green Soul Vienna Pro Ergonomic Chair (Grey)', categoryId: catId('FN-00000001'), brand: 'Green Soul', pricing: { basePrice: 14999, mrp: 18999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000036', name: 'Domex Fresh Guard Disinfectant Floor Cleaner 2L', categoryId: catId('CL-00000001'), brand: 'Domex', pricing: { basePrice: 245, mrp: 299, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000037', name: 'Himalaya Pure Hands Sanitizer 500ml', categoryId: catId('CL-00000001'), brand: 'Himalaya', pricing: { basePrice: 165, mrp: 199, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000038', name: 'Origami So Soft Toilet Roll (Pack of 12)', categoryId: catId('CL-00000002'), brand: 'Origami', pricing: { basePrice: 320, mrp: 399, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 12, packLabel: '12 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000039', name: 'Dettol Antiseptic Wipes (Pack of 80)', categoryId: catId('CL-00000002'), brand: 'Dettol', pricing: { basePrice: 195, mrp: 240, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 80, packLabel: '80 Wipes', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000040', name: 'Logitech Pebble Mouse 2 M750 (Graphite)', categoryId: catId('IT-00000001'), brand: 'Logitech', pricing: { basePrice: 2195, mrp: 2699, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 41–50 (mixed categories)
  const products5 = await Product.create([
    { sku: 'PRD00000041', name: 'Zebra Sarasa Clip Gel Pen 0.5mm (Pack of 5 - Blue)', categoryId: catId('OF-00000001'), brand: 'Zebra', pricing: { basePrice: 275, mrp: 325, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 5, packLabel: '5 Pens', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000042', name: 'Uniball Signo 207 Retractable Gel Pen (Black)', categoryId: catId('OF-00000001'), brand: 'Uniball', pricing: { basePrice: 110, mrp: 140, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000043', name: 'WD Elements 1TB Portable External Hard Drive', categoryId: catId('IT-00000002'), brand: 'Western Digital', pricing: { basePrice: 3400, mrp: 4199, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000044', name: 'Featherlite Amaze Revolving Chair (Black Mesh)', categoryId: catId('FN-00000001'), brand: 'Featherlite', pricing: { basePrice: 7200, mrp: 8999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000045', name: 'Nilkamal Scintilla 1200mm Computer Table', categoryId: catId('FN-00000002'), brand: 'Nilkamal', pricing: { basePrice: 5400, mrp: 6499, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000046', name: 'Savlon Hexa Advanced Hand Sanitizer 1L', categoryId: catId('CL-00000001'), brand: 'Savlon', pricing: { basePrice: 210, mrp: 260, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000047', name: 'Softouch Wet Wipes (Pack of 80)', categoryId: catId('CL-00000002'), brand: 'Softouch', pricing: { basePrice: 140, mrp: 175, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 80, packLabel: '80 Wipes', packUom: 'piece', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000048', name: 'Gumming Tape Brown 48mm x 50m (Pack of 6)', categoryId: catId('PK-00000001'), brand: 'Superfix', pricing: { basePrice: 180, mrp: 220, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'pack', packSize: 6, packLabel: '6 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000049', name: 'Midas Safety Heavy Duty Rubber Gloves (Pair)', categoryId: catId('SF-00000001'), brand: 'Midas Safety', pricing: { basePrice: 185, mrp: 225, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pair', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD00000050', name: 'Udyogi PU Coated Safety Gloves (Pack of 12 Pairs)', categoryId: catId('SF-00000001'), brand: 'Udyogi', pricing: { basePrice: 720, mrp: 900, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pack', packSize: 12, packLabel: '12 Pairs', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  const allProducts = [...products, ...products2, ...products3, ...products4, ...products5];
  console.log(`📦 Total Products: ${allProducts.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER 1 — Pranshu's Company (Indore HQ, Mumbai branch, Hyderabad branch)
  // ══════════════════════════════════════════════════════════════════════════

  const pranshuMain = await Customer.create({
    companyName: "Pranshu's Company",
    customerType: 'main_admin',
    clientHandle: 'pranshus-company',
    customerCode: 'CUST242017671',
    contactDetails: {
      primaryContact: 'Pranshu Agrawal',
      email: 'work.pranshu1607@gmail.com',
      phone: '9912636237',
      alternatePhone: '9912378623'
    },
    billToAddress: {
      addressLine1: '101, Kalani Nagar',
      addressLine2: 'Near Brilliant Convention Centre',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '101, Kalani Nagar',
      addressLine2: 'Near Brilliant Convention Centre',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    gstNumber: '23AQUPA5166F1Z5',
    panNumber: 'AQUPA5166F',
    addresses: {
      billing: {
        street: '101, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        country: 'India'
      },
      shipping: [{
        street: '101, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        isDefault: true
      }]
    },
    locations: [{
      name: "Pranshu's Company HQ",
      type: 'office',
      address: {
        street: '101, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010'
      },
      monthlyBudget: 500000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  const pranshuMumbai = await Customer.create({
    companyName: 'Mumbai',
    customerType: 'branch',
    customerCode: 'CUST809658310',
    branchCode: 'BR809658276',
    branchName: 'Mumbai',
    parentCustomerId: pranshuMain._id,
    mainAdminId: pranshuMain._id,
    contactDetails: {
      primaryContact: 'Akash Mehta',
      email: 'akash.mehta@pranshu.com',
      phone: '9821456789',
      alternatePhone: '9821456790'
    },
    billToAddress: {
      addressLine1: '504, Lodha Supremus',
      addressLine2: 'Powai',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400076',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '504, Lodha Supremus',
      addressLine2: 'Powai',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400076',
      country: 'India'
    },
    gstNumber: '27BQKPA4321L1Z8',
    panNumber: 'BQKPA4321L',
    addresses: {
      billing: {
        street: '504, Lodha Supremus, Powai',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400076',
        country: 'India'
      },
      shipping: [{
        street: '504, Lodha Supremus, Powai',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400076',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Mumbai Branch Office',
      type: 'office',
      address: {
        street: '504, Lodha Supremus, Powai',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400076'
      },
      monthlyBudget: 300000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'advance',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  const pranshuHyderabad = await Customer.create({
    companyName: 'Hyderabad',
    customerType: 'branch',
    customerCode: 'CUST133716022',
    branchCode: 'BR133716374',
    branchName: 'Hyderabad',
    parentCustomerId: pranshuMain._id,
    mainAdminId: pranshuMain._id,
    gstin: '36AADCP7891K1Z9',
    gstStateCode: '36',
    gstTradeName: "Pranshu's Company Hyderabad",
    gstNumber: '36AADCP7891K1Z9',
    panNumber: 'AADCP7891K',
    contactDetails: {
      primaryContact: 'Simran Kaur',
      email: 'simran.kaur@pranshu.com',
      phone: '9989273891',
      alternatePhone: '9989273892'
    },
    billToAddress: {
      addressLine1: '302, Cyber Towers',
      addressLine2: 'HITEC City',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500081',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '302, Cyber Towers',
      addressLine2: 'HITEC City',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500081',
      country: 'India'
    },
    addresses: {
      billing: {
        street: '302, Cyber Towers, HITEC City',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500081',
        country: 'India'
      },
      shipping: [{
        street: '302, Cyber Towers, HITEC City',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500081',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Hyderabad Branch Office',
      type: 'office',
      address: {
        street: '302, Cyber Towers, HITEC City',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500081'
      },
      monthlyBudget: 250000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER 2 — Nexus Trading Co. (Delhi HQ, Indore branch)
  // ══════════════════════════════════════════════════════════════════════════

  const nexusMain = await Customer.create({
    companyName: 'Nexus Trading Co.',
    customerType: 'main_admin',
    clientHandle: 'nexus-trading-co',
    customerCode: 'CUST551892034',
    contactDetails: {
      primaryContact: 'Vikram Malhotra',
      email: 'vikram@nexustrading.in',
      phone: '9811023456',
      alternatePhone: '9811023457'
    },
    billToAddress: {
      addressLine1: '12, Barakhamba Road',
      addressLine2: 'Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '12, Barakhamba Road',
      addressLine2: 'Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
      country: 'India'
    },
    gstNumber: '07AABCN1234M1Z5',
    panNumber: 'AABCN1234M',
    addresses: {
      billing: {
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001',
        country: 'India'
      },
      shipping: [{
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Nexus Trading HQ',
      type: 'office',
      address: {
        street: '12, Barakhamba Road, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001'
      },
      monthlyBudget: 800000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  const nexusIndore = await Customer.create({
    companyName: 'Indore',
    customerType: 'branch',
    customerCode: 'CUST551892178',
    branchCode: 'BR551892201',
    branchName: 'Indore',
    parentCustomerId: nexusMain._id,
    mainAdminId: nexusMain._id,
    gstin: '23AABCN1234M1Z7',
    gstStateCode: '23',
    gstTradeName: 'Nexus Trading Co. Indore',
    gstNumber: '23AABCN1234M1Z7',
    panNumber: 'AABCN1234M',
    contactDetails: {
      primaryContact: 'Rohit Joshi',
      email: 'rohit.joshi@nexustrading.in',
      phone: '9826012345',
      alternatePhone: '9826012346'
    },
    billToAddress: {
      addressLine1: '45, Vijay Nagar Square',
      addressLine2: 'Near Bombay Hospital',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '45, Vijay Nagar Square',
      addressLine2: 'Near Bombay Hospital',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      country: 'India'
    },
    addresses: {
      billing: {
        street: '45, Vijay Nagar Square, Near Bombay Hospital',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        country: 'India'
      },
      shipping: [{
        street: '45, Vijay Nagar Square, Near Bombay Hospital',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Nexus Indore Branch Office',
      type: 'office',
      address: {
        street: '45, Vijay Nagar Square',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010'
      },
      monthlyBudget: 200000,
      budgetUsed: 0,
      budgetPeriod: 'monthly',
      isActive: true
    }],
    settings: {
      accessModes: ['web', 'mobile'],
      paymentTerms: 'net_30',
      approvalRequired: true,
      byvEnabled: false
    },
    isActive: true
  });

  // ══════════════════════════════════════════════════════════════════════════
  // USERS
  // ══════════════════════════════════════════════════════════════════════════

  const users = await User.create([
    // ── Super Admin ──
    {
      email: 'admin@tradenxt.com',
      password: 'password123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      userType: 'super_admin',
      isActive: true
    },

    // ── Pranshu's Company — HQ Users ──
    {
      email: 'central@pranshu.com',
      password: 'password123',
      firstName: 'Pranshu',
      lastName: 'Agrawal',
      phone: '9912636237',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: pranshuMain._id,
      isActive: true
    },
    {
      email: 'branch@pranshu.com',
      password: 'password123',
      firstName: 'Neha',
      lastName: 'Verma',
      phone: '9182349080',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      isActive: true
    },
    {
      email: 'branch2@pranshu.com',
      password: 'password123',
      firstName: 'Rahul',
      lastName: 'Tiwari',
      phone: '9902938409',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      isActive: true
    },

    // ── Pranshu's Company — Mumbai Branch Users ──
    {
      email: 'central1@pranshu.com',
      password: 'password123',
      firstName: 'Akash',
      lastName: 'Mehta',
      phone: '9821456789',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: pranshuMain._id,
      branchId: pranshuMumbai._id,
      isActive: true
    },
    {
      email: 'branch1@pranshu.com',
      password: 'password123',
      firstName: 'Priya',
      lastName: 'Deshmukh',
      phone: '9821567890',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      branchId: pranshuMumbai._id,
      isActive: true
    },
    {
      email: 'branchweb@pranshu.com',
      password: 'password123',
      firstName: 'Karan',
      lastName: 'Shah',
      phone: '9821678901',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      branchId: pranshuMumbai._id,
      isActive: true
    },

    // ── Pranshu's Company — Hyderabad Branch Users ──
    {
      email: 'centralhyd@pranshu.com',
      password: 'password123',
      firstName: 'Simran',
      lastName: 'Kaur',
      phone: '9989273891',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: pranshuMain._id,
      branchId: pranshuHyderabad._id,
      canApproveOrders: true,
      isActive: true
    },
    {
      email: 'branchhyd@pranshu.com',
      password: 'password123',
      firstName: 'Arjun',
      lastName: 'Reddy',
      phone: '9989384567',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      branchId: pranshuHyderabad._id,
      isActive: true
    },
    {
      email: 'branchhyd2@pranshu.com',
      password: 'password123',
      firstName: 'Deepika',
      lastName: 'Rao',
      phone: '9989495678',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: pranshuMain._id,
      branchId: pranshuHyderabad._id,
      isActive: true
    },

    // ── Nexus Trading Co. — HQ Users (Delhi) ──
    {
      email: 'vikram@nexustrading.in',
      password: 'password123',
      firstName: 'Vikram',
      lastName: 'Malhotra',
      phone: '9811023456',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: nexusMain._id,
      isActive: true
    },
    {
      email: 'anita@nexustrading.in',
      password: 'password123',
      firstName: 'Anita',
      lastName: 'Kapoor',
      phone: '9811034567',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: nexusMain._id,
      isActive: true
    },

    // ── Nexus Trading Co. — Indore Branch Users ──
    {
      email: 'rohit@nexustrading.in',
      password: 'password123',
      firstName: 'Rohit',
      lastName: 'Joshi',
      phone: '9826012345',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: nexusMain._id,
      branchId: nexusIndore._id,
      canApproveOrders: true,
      isActive: true
    },
    {
      email: 'meena@nexustrading.in',
      password: 'password123',
      firstName: 'Meena',
      lastName: 'Patel',
      phone: '9826023456',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: nexusMain._id,
      branchId: nexusIndore._id,
      isActive: true
    }
  ]);

  // User references
  const userByEmail = (email) => users.find(u => u.email === email)._id;

  // ══════════════════════════════════════════════════════════════════════════
  // CUSTOMER PRODUCT CATALOG — assign all products to all customers
  // ══════════════════════════════════════════════════════════════════════════

  const allCustomers = [pranshuMain, pranshuMumbai, pranshuHyderabad, nexusMain, nexusIndore];
  const catalogOps = [];
  for (const cust of allCustomers) {
    for (const prod of allProducts) {
      catalogOps.push({
        updateOne: {
          filter: { customerId: cust._id, productId: prod._id },
          update: { $setOnInsert: { customerId: cust._id, productId: prod._id, customPrice: prod.pricing?.basePrice || 0, isActive: true } },
          upsert: true
        }
      });
    }
  }
  await CustomerProductCatalog.bulkWrite(catalogOps);
  console.log(`📎 Catalog entries: ${catalogOps.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR — Sharma Suppliers (linked to Pranshu's Company)
  // ══════════════════════════════════════════════════════════════════════════

  const sharmaSuppliersVendor = await Vendor.create({
    companyName: 'Sharma Suppliers',
    vendorHandle: 'sharma-suppliers',
    brandName: 'Sharma Products',
    distributorBrands: ['Sharma Products'],
    msmeNumber: 'UDYAM-MH-01-0012345',
    gstin: '27AABCR5055K1Z0',
    pan: 'AQUPA9866R',
    contactPerson: {
      name: 'Akshay Sharma',
      email: 'vendor2@pranshu.com',
      phone: '8567567674'
    },
    secondaryContact: {
      phone: '6234523452'
    },
    address: {
      addressLine1: '401, Vaibhav Nagar',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400069',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: '401, Vaibhav Nagar',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400069',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Sharma Industrial Supplies',
      accountNumber: '911010026558',
      ifscCode: 'HDFC0005678',
      bankName: 'HDFC Bank',
      branch: 'Powai',
      accountType: 'current'
    },
    categories: categories.map(c => c._id),
    serviceablePincodes: [],
    serviceableCities: [],
    serviceableStates: [],
    leadTimeDays: 7,
    paymentTerms: 'net_30',
    creditDays: 15,
    preferredDeliveryDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  // Vendor Mapping — all categories, all-India
  await VendorMapping.create({
    vendorId: sharmaSuppliersVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 50,
      maxOrderValuePerDay: 1000000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'standard',
    minimumOrderValue: 0,
    leadTimeDays: 7,
    isActive: true
  });

  // Vendor User — Sharma Suppliers (with credentials set)
  await User.create({
    email: 'vendor2@pranshu.com',
    username: 'tradenxt-ven-00000001',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Akshay',
    lastName: 'Sharma',
    phone: '8567567674',
    role: 'vendor',
    userType: 'vendor',
    vendorId: sharmaSuppliersVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${sharmaSuppliersVendor.companyName} (${sharmaSuppliersVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | All categories | All-India service`);
  console.log(`   Credentials set (password123)`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR 2 — Gupta Office Solutions (linked to Pranshu's Company)
  // ══════════════════════════════════════════════════════════════════════════

  const guptaOfficeVendor = await Vendor.create({
    companyName: 'Gupta Office Solutions',
    vendorHandle: 'gupta-office-solutions',
    brandName: 'GOS Enterprises',
    distributorBrands: ['GOS Enterprises'],
    msmeNumber: 'UDYAM-MP-02-0023456',
    gstin: '23AAFCG7821M1Z3',
    pan: 'AAFCG7821M',
    contactPerson: {
      name: 'Rajesh Gupta',
      email: 'rajesh@guptaoffice.in',
      phone: '9425067891',
      designation: 'Managing Director'
    },
    secondaryContact: {
      name: 'Sunita Gupta',
      email: 'sunita@guptaoffice.in',
      phone: '9425067892',
      designation: 'Operations Head'
    },
    address: {
      addressLine1: '78, Sapna Sangeeta Road',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      landmark: 'Near Sapna Sangeeta Mall',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: '12, Industrial Area, Pithampur',
      city: 'Dhar',
      state: 'Madhya Pradesh',
      pincode: '454775',
      landmark: 'Opposite AKVN Office',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Gupta Office Solutions Pvt Ltd',
      accountNumber: '50200045678901',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branch: 'Sapna Sangeeta Indore',
      accountType: 'current'
    },
    categories: [catId('OF-00000001'), catId('OF-00000002'), catId('IT-00000001'), catId('IT-00000002'), catId('PK-00000001')],
    serviceablePincodes: [],
    serviceableCities: ['Indore', 'Bhopal', 'Ujjain', 'Dewas'],
    serviceableStates: ['Madhya Pradesh', 'Rajasthan'],
    leadTimeDays: 5,
    paymentTerms: 'net_30',
    creditDays: 30,
    preferredDeliveryDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  await VendorMapping.create({
    vendorId: guptaOfficeVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 30,
      maxOrderValuePerDay: 500000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'competitive',
    minimumOrderValue: 0,
    leadTimeDays: 5,
    isActive: true
  });

  await User.create({
    email: 'rajesh@guptaoffice.in',
    username: 'tradenxt-ven-00000002',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Rajesh',
    lastName: 'Gupta',
    phone: '9425067891',
    role: 'vendor',
    userType: 'vendor',
    vendorId: guptaOfficeVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${guptaOfficeVendor.companyName} (${guptaOfficeVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | 5 categories | MP + Rajasthan`);
  console.log(`   Credentials set (password123)`);

  // ══════════════════════════════════════════════════════════════════════════
  // VENDOR 3 — Capital Facilities Services (linked to Nexus Trading Co.)
  // ══════════════════════════════════════════════════════════════════════════

  const capitalFacilitiesVendor = await Vendor.create({
    companyName: 'Capital Facilities Services',
    vendorHandle: 'capital-facilities-services',
    brandName: 'CapFac',
    distributorBrands: ['CapFac'],
    msmeNumber: 'UDYAM-DL-03-0034567',
    gstin: '07AABCC9012N1Z6',
    pan: 'AABCC9012N',
    contactPerson: {
      name: 'Manish Tandon',
      email: 'manish@capitalfacilities.co.in',
      phone: '9810456723',
      designation: 'Director'
    },
    secondaryContact: {
      name: 'Pooja Bhatt',
      email: 'pooja@capitalfacilities.co.in',
      phone: '9810456724',
      designation: 'Supply Chain Manager'
    },
    address: {
      addressLine1: '214, Okhla Industrial Estate Phase-III',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110020',
      landmark: 'Near Govindpuri Metro Station',
      country: 'India'
    },
    warehouseAddress: {
      addressLine1: 'Plot 45, Sector 63',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      landmark: 'Near Fortis Hospital',
      country: 'India'
    },
    bankDetails: {
      accountName: 'Capital Facilities Services LLP',
      accountNumber: '917020043567812',
      ifscCode: 'UTIB0002345',
      bankName: 'Axis Bank',
      branch: 'Okhla Phase III New Delhi',
      accountType: 'current'
    },
    categories: [catId('CL-00000001'), catId('CL-00000002'), catId('PK-00000001'), catId('SF-00000001'), catId('FN-00000001'), catId('FN-00000002')],
    serviceablePincodes: [],
    serviceableCities: ['New Delhi', 'Noida', 'Gurgaon', 'Faridabad', 'Ghaziabad'],
    serviceableStates: ['Delhi', 'Uttar Pradesh', 'Haryana'],
    leadTimeDays: 4,
    paymentTerms: 'net_30',
    creditDays: 45,
    preferredDeliveryDays: ['Mon', 'Wed', 'Fri'],
    portalAccess: true,
    status: 'active',
    ownerType: 'tradenxt',
    ownerClientId: null,
    isActive: true
  });

  await VendorMapping.create({
    vendorId: capitalFacilitiesVendor._id,
    categories: categories.map(c => ({ categoryId: c._id, priority: 5, isActive: true })),
    serviceableLocations: {
      allIndia: true,
      pincodes: [],
      cities: [],
      states: []
    },
    capacity: {
      maxOrdersPerDay: 40,
      maxOrderValuePerDay: 800000,
      currentOrdersToday: 0,
      currentValueToday: 0
    },
    pricingTier: 'standard',
    minimumOrderValue: 0,
    leadTimeDays: 4,
    isActive: true
  });

  await User.create({
    email: 'manish@capitalfacilities.co.in',
    username: 'tradenxt-ven-00000003',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Manish',
    lastName: 'Tandon',
    phone: '9810456723',
    role: 'vendor',
    userType: 'vendor',
    vendorId: capitalFacilitiesVendor._id,
    vendorClientId: null,
    isActive: true
  });

  console.log(`🏭 Vendor: ${capitalFacilitiesVendor.companyName} (${capitalFacilitiesVendor.vendorCode})`);
  console.log(`   TradeNXT-managed | 6 categories | NCR region`);
  console.log(`   Credentials set (password123)`);
  // ══════════════════════════════════════════════════════════════════════════
  // ESCROW WALLETS (5)
  // ══════════════════════════════════════════════════════════════════════════

  // Escrow Wallet for Sharma Suppliers vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: sharmaSuppliersVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Akshay',
    balance: 0,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Sharma Industrial Supplies',
      accountNumber: '911010026558',
      ifscCode: 'HDFC0005678',
      bankName: 'HDFC Bank',
      branch: 'Powai',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  // Escrow Wallets for Pranshu's Company - one per entity (HQ + branches)
  await EscrowWallet.create([
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (HQ)", branchId: null, balance: 0, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Mumbai)", branchId: pranshuMumbai._id, balance: 0, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: pranshuMain._id, ownerRef: 'Customer', ownerName: "Pranshu's Company (Hyderabad)", branchId: pranshuHyderabad._id, balance: 0, holdAmount: 0, isActive: true, bankAccounts: [] }
  ]);

  // Escrow Wallets for Nexus Trading Co. - one per entity (HQ + branch)
  await EscrowWallet.create([
    { ownerType: 'client', ownerId: nexusMain._id, ownerRef: 'Customer', ownerName: 'Nexus Trading Co. (HQ)', branchId: null, balance: 0, holdAmount: 0, isActive: true, bankAccounts: [] },
    { ownerType: 'client', ownerId: nexusMain._id, ownerRef: 'Customer', ownerName: 'Nexus Trading Co. (Indore)', branchId: nexusIndore._id, balance: 0, holdAmount: 0, isActive: true, bankAccounts: [] }
  ]);

  // Escrow Wallet for Gupta Office Solutions vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: guptaOfficeVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Rajesh',
    balance: 0,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Gupta Office Solutions Pvt Ltd',
      accountNumber: '50200045678901',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branch: 'Sapna Sangeeta Indore',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  // ══════════════════════════════════════════════════════════════════════════
  // INVOICE SETTINGS — one per customer/branch (no vendor link)
  // ══════════════════════════════════════════════════════════════════════════

  await InvoiceSetting.create([
    { customerId: pranshuMain._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: pranshuMumbai._id, paymentTerms: 'Immediate', isActive: true },
    { customerId: pranshuHyderabad._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: nexusMain._id, paymentTerms: 'Net 45', isActive: true },
    { customerId: nexusIndore._id, paymentTerms: 'Net 30', isActive: true }
  ]);

  console.log('📋 Invoice Settings: 5 (one per customer/branch)');

  // Escrow Wallet for Capital Facilities Services vendor
  await EscrowWallet.create({
    ownerType: 'vendor',
    ownerId: capitalFacilitiesVendor._id,
    ownerRef: 'Vendor',
    ownerName: 'Manish',
    balance: 0,
    holdAmount: 0,
    isActive: true,
    bankAccounts: [{
      accountName: 'Capital Facilities Services LLP',
      accountNumber: '917020043567812',
      ifscCode: 'UTIB0002345',
      bankName: 'Axis Bank',
      branch: 'Okhla Phase III New Delhi',
      accountType: 'current',
      isPrimary: true,
      isVerified: false
    }]
  });

  console.log('Escrow Wallets: 8 (3 vendors + 3 Pranshu + 2 Nexus)');

  // ══════════════════════════════════════════════════════════════════════════
  // BUDGETS (3)
  // ══════════════════════════════════════════════════════════════════════════

  // Budget for Hyderabad branch (monthly, 2 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: pranshuHyderabad._id,
    budgetType: 'branch',
    parentBudgetId: null,
    allocatedAmount: 200000,
    usedAmount: 0,
    availableAmount: 200000,
    period: 'monthly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2026-08-07T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  // Budget for Mumbai branch (yearly, 5 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: pranshuMumbai._id,
    budgetType: 'branch',
    parentBudgetId: null,
    allocatedAmount: 500000,
    usedAmount: 0,
    availableAmount: 500000,
    period: 'yearly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2027-07-08T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  // Budget for HQ main (quarterly, 5 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: null,
    budgetType: 'main',
    parentBudgetId: null,
    allocatedAmount: 500000,
    usedAmount: 0,
    availableAmount: 500000,
    period: 'quarterly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2026-10-06T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  console.log('📊 Budgets: 3');

  // ══════════════════════════════════════════════════════════════════════════
  // HELPERS for order seeding
  // ══════════════════════════════════════════════════════════════════════════

  const Order = require('../src/models/Order');
  const Invoice = require('../src/models/Invoice');
  const DeliveryChallan = require('../src/models/DeliveryChallan');
  const ClientPayment = require('../src/models/ClientPayment');
  const VendorOrder = require('../src/models/VendorOrder');
  const VendorPayment = require('../src/models/VendorPayment');
  const WalletTransaction = require('../src/models/WalletTransaction');

  await Order.deleteMany({});
  await Invoice.deleteMany({});
  await DeliveryChallan.deleteMany({});
  await ClientPayment.deleteMany({});
  await VendorOrder.deleteMany({});
  await VendorPayment.deleteMany({});
  await WalletTransaction.deleteMany({});

  // Mirrors autoInvoiceService.js TERMS_DAYS — keep in sync if payment terms change
  const TERMS_DAYS = { 'Net 15': 15, 'Net 30': 30, 'Net 45': 45, 'Net 60': 60, 'Immediate': 0 };
  // Returns a random Date between two dates
  const rndDate = (from, to) => new Date(from.getTime() + Math.random() * (to.getTime() - from.getTime()));
  const JAN1  = new Date('2026-01-01T08:00:00.000Z');
  const TODAY = new Date('2026-07-20T18:00:00.000Z');

  // Build order line items + totals from product list
  const buildItems = (lines) => {
    let subtotal = 0, totalDiscount = 0, taxableAmount = 0, gstTotal = 0, grandTotal = 0;
    const items = lines.map(({ prod, qty }) => {
      const unitPrice    = prod.pricing.basePrice;
      const discAmt      = 0;
      const taxable      = unitPrice * qty;
      const gstAmt       = parseFloat((taxable * prod.pricing.gstRate / 100).toFixed(2));
      const total        = parseFloat((taxable + gstAmt).toFixed(2));
      subtotal      += taxable;
      taxableAmount += taxable;
      gstTotal      += gstAmt;
      grandTotal    += total;
      return {
        productId: prod._id, sku: prod.sku, name: prod.name,
        quantity: qty, unitPrice, discountPercent: 0, discountAmount: discAmt,
        taxableAmount: taxable, gstRate: prod.pricing.gstRate, gstAmount: gstAmt, totalAmount: total
      };
    });
    return { items, totals: { subtotal: parseFloat(subtotal.toFixed(2)), totalDiscount, taxableAmount: parseFloat(taxableAmount.toFixed(2)), gstTotal: parseFloat(gstTotal.toFixed(2)), grandTotal: parseFloat(grandTotal.toFixed(2)) } };
  };

  // Product shorthand
  const p = (sku) => allProducts.find(x => x.sku === sku);

  // Consolidated invoice upsert (mirrors autoInvoiceService logic)
  const consolidatedMap = {}; // key: gstin|fallback -> invoiceDoc
  const upsertConsolidated = async ({ hqId, branchId, billingEntity, paymentTerms, cycleDays, orderDoc, items, totals, placedDate, adminId }) => {
    const gstin = billingEntity?.gstin || billingEntity?.gstNumber || null;
    const key   = branchId ? (gstin || `${hqId}-${branchId}`) : (gstin || `${hqId}-hq`);

    const dueDate = new Date(placedDate);
    dueDate.setDate(dueDate.getDate() + cycleDays);

    const billingAddress = billingEntity?.billToAddress?.addressLine1 ? {
      branchName:   billingEntity.companyName || '',
      addressLine1: billingEntity.billToAddress.addressLine1 || '',
      addressLine2: billingEntity.billToAddress.addressLine2 || '',
      city:         billingEntity.billToAddress.city         || '',
      state:        billingEntity.billToAddress.state        || '',
      pincode:      billingEntity.billToAddress.pincode      || '',
      country:      'India',
      gstin:        billingEntity.gstin || billingEntity.gstNumber || '',
      gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
    } : {};

    // Immediate/advance: always a fresh consolidated invoice per order (same-day due date)
    if (paymentTerms === 'Immediate') {
      await Invoice.create({
        invoiceType: 'consolidated', customerId: hqId, branchId: branchId || null,
        orderIds: [orderDoc._id], invoiceDate: placedDate, dueDate,
        amount: totals.grandTotal, paymentTerms, items: [...items],
        totals: { ...totals }, billingPeriod: { startDate: placedDate, endDate: dueDate },
        generatedBy: adminId, status: 'sent', billingAddress,
        notes: `Consolidated invoice · 1 order (immediate)`
      });
      return;
    }

    // Net terms: merge into open cycle or start a new one
    let existing = consolidatedMap[key];
    if (existing && new Date(existing.dueDate) <= placedDate) {
      existing = null;
      delete consolidatedMap[key];
    }

    if (existing) {
      existing.items.push(...items);
      existing.orderIds.push(orderDoc._id);
      existing.amount = parseFloat((existing.amount + totals.grandTotal).toFixed(2));
      existing.totals.subtotal      = parseFloat((existing.totals.subtotal      + totals.subtotal).toFixed(2));
      existing.totals.totalDiscount = parseFloat((existing.totals.totalDiscount + totals.totalDiscount).toFixed(2));
      existing.totals.taxableAmount = parseFloat((existing.totals.taxableAmount + totals.taxableAmount).toFixed(2));
      existing.totals.gstTotal      = parseFloat((existing.totals.gstTotal      + totals.gstTotal).toFixed(2));
      existing.totals.grandTotal    = parseFloat((existing.totals.grandTotal    + totals.grandTotal).toFixed(2));
      existing.notes = `Consolidated invoice · ${existing.orderIds.length} orders`;
      if (!existing.customerId) existing.customerId = hqId;
      if (existing.branchId === undefined) existing.branchId = branchId || null;
      await existing.save();
    } else {
      const inv = await Invoice.create({
        invoiceType: 'consolidated', customerId: hqId, branchId: branchId || null,
        orderIds: [orderDoc._id], invoiceDate: placedDate, dueDate,
        amount: totals.grandTotal, paymentTerms, items: [...items],
        totals: { ...totals }, billingPeriod: { startDate: placedDate, endDate: dueDate },
        generatedBy: adminId, status: 'sent', billingAddress,
        notes: `Consolidated invoice · 1 order`
      });
      consolidatedMap[key] = inv;
    }
  };

  // Full order creation helper
  const createOrder = async ({ num, placedByEmail, custId, branchId, hqId, billingEntity, vendor, lines, orderDate, paymentTerms }) => {
    const placedBy = userByEmail(placedByEmail);
    const adminId  = userByEmail('admin@tradenxt.com');
    const { items, totals } = buildItems(lines);
    const cycleDays = TERMS_DAYS[paymentTerms] ?? 30;
    const deliveryDate = new Date(orderDate);
    deliveryDate.setDate(deliveryDate.getDate() + vendor.leadTimeDays);

    // Billing + shipping address snapshot from billingEntity
    const ba = billingEntity.billToAddress || {};
    const billingAddress = { addressLine1: ba.addressLine1||'', addressLine2: ba.addressLine2||'', city: ba.city||'', state: ba.state||'', pincode: ba.pincode||'', country: 'India' };
    const shippingAddress = { ...billingAddress };

    // 1. Order
    const order = await Order.create({
      orderType: 'catalogue',
      customerId: custId,
      branchId: branchId || null,
      placedBy,
      items,
      totals,
      billingAddress,
      shippingAddress,
      branchGstin: billingEntity.gstin || billingEntity.gstNumber || '',
      gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || '',
      status: 'delivered',
      budgetDeducted: true,
      approvalStatus: 'approved',
      approvedBy: adminId,
      approvedAt: orderDate,
      requiresApproval: false,
      assignedVendorId: vendor._id,
      assignedVendorName: vendor.companyName,
      vendors: [{ vendorId: vendor._id, vendorName: vendor.companyName, assignedItems: items.map(i => i.productId), status: 'delivered', expectedDelivery: deliveryDate }],
      routingStatus: 'assigned',
      invoiceStatus: 'not_generated',
      createdAt: orderDate,
      updatedAt: deliveryDate,
      timeline: [
        { status: 'approved',    timestamp: orderDate,    updatedBy: adminId, comments: 'Order approved' },
        { status: 'processing',  timestamp: new Date(orderDate.getTime() + 86400000), updatedBy: adminId, comments: 'Processing' },
        { status: 'shipped',     timestamp: new Date(orderDate.getTime() + 86400000 * 3), updatedBy: adminId, comments: 'Shipped' },
        { status: 'delivered',   timestamp: deliveryDate, updatedBy: adminId, comments: 'Delivered' }
      ]
    });

    // 2. Delivery Challan
    const challan = await DeliveryChallan.create({
      orderId: order._id,
      challanDate: deliveryDate,
      challanType: 'Sale',
      deliverTo: {
        branchName:   billingEntity.companyName || billingEntity.branchName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city:         ba.city         || '',
        state:        ba.state        || '',
        pincode:      ba.pincode      || '',
        country:      'India',
        gstin:        billingEntity.gstin || billingEntity.gstNumber || '',
        gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
      },
      placeOfSupply: ba.state || '',
      items: items.map((it, i) => ({ srNo: i + 1, itemName: it.name, hsnCode: '', quantity: it.quantity, unit: 'pcs' })),
      totalItemsCount: items.length,
      branchId: branchId || null,
      generatedBy: adminId,
      status: 'generated',
      invoiceStatus: 'uninvoiced'
    });

    // 3. Single Invoice (client-facing)
    const dueDate = new Date(deliveryDate);
    dueDate.setDate(dueDate.getDate() + cycleDays);
    const invoice = await Invoice.create({
      invoiceType: 'single',
      orderId: order._id,
      customerId: custId,
      branchId: branchId || null,
      invoiceDate: deliveryDate,
      dueDate,
      amount: totals.grandTotal,
      paymentTerms,
      items: items.map(it => ({ ...it, challanNumber: challan.challanNumber })),
      totals,
      billingAddress: {
        branchName:   billingEntity.companyName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city:         ba.city         || '',
        state:        ba.state        || '',
        pincode:      ba.pincode      || '',
        country:      'India',
        gstin:        billingEntity.gstin || billingEntity.gstNumber || '',
        gstTradeName: billingEntity.gstTradeName || billingEntity.companyName || ''
      },
      shippingAddress,
      generatedBy: adminId,
      status: 'sent',
      deliveryChallanNumber: challan.challanNumber,
      notes: `Invoice for order ${order.orderNumber}`
    });

    // 4. Update order + challan with invoice ref
    await Order.findByIdAndUpdate(order._id, { invoiceId: invoice._id, invoiceStatus: 'generated' });
    await DeliveryChallan.findByIdAndUpdate(challan._id, { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: deliveryDate });

    // 5. Consolidated invoice upsert (all terms — Immediate gets own per-order invoice)
    await upsertConsolidated({
      hqId, branchId, billingEntity, paymentTerms, cycleDays,
      orderDoc: order, items: items.map(it => ({ ...it, challanNumber: challan.challanNumber })),
      totals, placedDate: deliveryDate, adminId
    });

    // 6. ClientPayment — generated per consolidated invoice after all orders seeded (see post-seed pass below)
    // vendorPrice for vendor-side docs = sum of product base prices
    const vendorPrice   = parseFloat(items.reduce((s, it) => {
      const prod = allProducts.find(p => p._id.toString() === it.productId.toString());
      return s + (prod?.pricing?.basePrice || it.unitPrice) * it.quantity;
    }, 0).toFixed(2));
    const marginApplied = parseFloat((totals.taxableAmount - vendorPrice).toFixed(2));

    // ── VENDOR-SIDE DOCUMENTS ──────────────────────────────────────────────

    // 7. VendorOrder (Purchase Order sent to vendor)
    const vendorOrder = await VendorOrder.create({
      orderId: order._id,
      vendorId: vendor._id,
      items: items.map(it => ({
        productId:   it.productId,
        productName: it.name,
        sku:         it.sku,
        quantity:    it.quantity,
        unit:        'pcs',
        unitPrice:   parseFloat((it.unitPrice * 0.85).toFixed(2)),
        totalPrice:  parseFloat((it.unitPrice * 0.85 * it.quantity).toFixed(2))
      })),
      totalAmount:         vendorPrice,
      vendorStatus:        'delivered',
      assignedAt:          orderDate,
      acknowledgedAt:      new Date(orderDate.getTime() + 30 * 60 * 1000),
      acceptedAt:          new Date(orderDate.getTime() + 60 * 60 * 1000),
      expectedDeliveryDate: deliveryDate,
      actualDeliveryDate:  deliveryDate,
      tatDays:             vendor.leadTimeDays,
      slaStatus:           'on_time',
      deliveryAddress: {
        branchName:   billingEntity.companyName || '',
        addressLine1: ba.addressLine1 || '',
        addressLine2: ba.addressLine2 || '',
        city:         ba.city         || '',
        state:        ba.state        || '',
        pincode:      ba.pincode      || '',
        country:      'India'
      },
      performanceMetrics: { acknowledgmentTime: 30, acceptanceTime: 60, fulfillmentTime: vendor.leadTimeDays, onTimeDelivery: true },
      isActive: true
    });

    // 8. Vendor Invoice (visible on vendor portal)
    const vendorInvoiceDue = new Date(deliveryDate);
    vendorInvoiceDue.setDate(vendorInvoiceDue.getDate() + (vendor.creditDays || 30));
    const vendorInvoice = await Invoice.create({
      invoiceType:    'single',
      isVendorInvoice: true,
      vendorId:       vendor._id,
      vendorOrderId:  vendorOrder._id,
      orderId:        order._id,
      invoiceDate:    deliveryDate,
      dueDate:        vendorInvoiceDue,
      amount:         vendorPrice,
      paymentTerms:   'Net 30',
      items: items.map(it => ({
        productId:     it.productId,
        sku:           it.sku,
        name:          it.name,
        quantity:      it.quantity,
        unitPrice:     parseFloat((it.unitPrice * 0.85).toFixed(2)),
        discountAmount: 0,
        taxableAmount: parseFloat((it.unitPrice * 0.85 * it.quantity).toFixed(2)),
        gstRate:       it.gstRate,
        gstAmount:     parseFloat((it.unitPrice * 0.85 * it.quantity * it.gstRate / 100).toFixed(2)),
        totalAmount:   parseFloat((it.unitPrice * 0.85 * it.quantity * (1 + it.gstRate / 100)).toFixed(2)),
        challanNumber: challan.challanNumber
      })),
      totals: {
        subtotal:      vendorPrice,
        totalDiscount: 0,
        taxableAmount: vendorPrice,
        gstTotal:      parseFloat((vendorPrice * 0.18).toFixed(2)),
        grandTotal:    parseFloat((vendorPrice * 1.18).toFixed(2))
      },
      billingAddress: {
        branchName:   vendor.companyName,
        addressLine1: vendor.address?.addressLine1 || '',
        city:         vendor.address?.city         || '',
        state:        vendor.address?.state        || '',
        pincode:      vendor.address?.pincode      || '',
        country:      'India',
        gstin:        vendor.gstin || ''
      },
      generatedBy:          adminId,
      status:               'sent',
      deliveryChallanNumber: challan.challanNumber,
      threeWayMatch: { status: 'matched', matchedAt: deliveryDate, matchScore: 100 },
      notes: `Vendor invoice for order ${order.orderNumber}`
    });

    // 9. VendorPayment (settlement — payable, not yet settled)
    const settlementDate = new Date(deliveryDate);
    settlementDate.setDate(settlementDate.getDate() + (vendor.creditDays || 30));
    const vendorPayment = await VendorPayment.create({
      orderId:          order._id,
      vendorId:         vendor._id,
      vendorOrderId:    vendorOrder._id,
      vendorPrice,
      platformFeePercent: 2,
      platformFeeAmount:  parseFloat((vendorPrice * 0.02).toFixed(2)),
      netPayable:         parseFloat((vendorPrice * 0.98).toFixed(2)),
      gstOnFee:           parseFloat((vendorPrice * 0.02 * 0.18).toFixed(2)),
      status:             'delivery_confirmed',
      settlementDate,
      notes: `Payable for vendor order ${vendorOrder.vendorOrderNumber}`
    });

    // 10. WalletTransaction — hold on vendor escrow wallet (pending settlement)
    const vendorWallet = await EscrowWallet.findOne({ ownerId: vendor._id, ownerType: 'vendor' });
    if (vendorWallet) {
      const netPayable = parseFloat((vendorPrice * 0.98).toFixed(2));
      vendorWallet.holdAmount = parseFloat((vendorWallet.holdAmount + netPayable).toFixed(2));
      await vendorWallet.save();
      await WalletTransaction.create({
        walletId:        vendorWallet._id,
        type:            'hold',
        amount:          netPayable,
        balanceAfter:    vendorWallet.balance,
        description:     `Payable held for order ${order.orderNumber} — ${vendor.companyName}`,
        referenceType:   'vendor_settlement',
        referenceId:     order._id,
        approvalStatus:  'pending',
        paymentMode:     'bank_transfer',
        initiatedBy:     adminId
      });
    }

    return order;
  };


  // ══════════════════════════════════════════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════════════

  // Order 1 — Pranshu HQ central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000006'), qty: 3 }, { prod: p('PRD00000004'), qty: 5 }, { prod: p('PRD00000001'), qty: 10 }],
    orderDate: rndDate(new Date('2026-01-03T08:00:00Z'), new Date('2026-01-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 2 — Nexus HQ central admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000011'), qty: 4 }, { prod: p('PRD00000016'), qty: 8 }],
    orderDate: rndDate(new Date('2026-01-05T08:00:00Z'), new Date('2026-01-12T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 3 — Mumbai branch admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'branch1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000008'), qty: 2 }, { prod: p('PRD00000019'), qty: 5 }],
    orderDate: rndDate(new Date('2026-01-07T08:00:00Z'), new Date('2026-01-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 4 — Nexus Indore central admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000024'), qty: 3 }, { prod: p('PRD00000036'), qty: 6 }],
    orderDate: rndDate(new Date('2026-01-08T08:00:00Z'), new Date('2026-01-15T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 5 — Hyderabad central admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000009'), qty: 4 }, { prod: p('PRD00000032'), qty: 3 }, { prod: p('PRD00000027'), qty: 2 }],
    orderDate: rndDate(new Date('2026-01-10T08:00:00Z'), new Date('2026-01-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 1–5 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 6–10  (Jan–Feb 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 6 — Nexus HQ branch admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000014'), qty: 1 }, { prod: p('PRD00000020'), qty: 6 }],
    orderDate: rndDate(new Date('2026-01-12T08:00:00Z'), new Date('2026-01-19T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 7 — Pranshu HQ branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000002'), qty: 15 }, { prod: p('PRD00000023'), qty: 4 }],
    orderDate: rndDate(new Date('2026-01-13T08:00:00Z'), new Date('2026-01-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 8 — Mumbai central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000029'), qty: 2 }, { prod: p('PRD00000040'), qty: 3 }],
    orderDate: rndDate(new Date('2026-01-15T08:00:00Z'), new Date('2026-01-22T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 9 — Nexus Indore branch admin · Capital Facilities · Jan
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000038'), qty: 4 }, { prod: p('PRD00000025'), qty: 2 }],
    orderDate: rndDate(new Date('2026-01-17T08:00:00Z'), new Date('2026-01-24T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 10 — Hyderabad branch admin · Gupta Office · Jan
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000033'), qty: 8 }, { prod: p('PRD00000022'), qty: 6 }],
    orderDate: rndDate(new Date('2026-01-20T08:00:00Z'), new Date('2026-01-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 6–10 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 11–15  (Feb 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 11 — Pranshu HQ central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000035'), qty: 1 }, { prod: p('PRD00000017'), qty: 8 }],
    orderDate: rndDate(new Date('2026-02-02T08:00:00Z'), new Date('2026-02-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 12 — Nexus HQ central admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000013'), qty: 6 }, { prod: p('PRD00000039'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-04T08:00:00Z'), new Date('2026-02-11T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 13 — Mumbai branch admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'branchweb@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000030'), qty: 3 }, { prod: p('PRD00000005'), qty: 20 }],
    orderDate: rndDate(new Date('2026-02-06T08:00:00Z'), new Date('2026-02-13T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 14 — Nexus Indore central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000007'), qty: 5 }, { prod: p('PRD00000021'), qty: 10 }],
    orderDate: rndDate(new Date('2026-02-10T08:00:00Z'), new Date('2026-02-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 15 — Hyderabad branch admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'branchhyd2@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000044'), qty: 2 }, { prod: p('PRD00000018'), qty: 6 }],
    orderDate: rndDate(new Date('2026-02-12T08:00:00Z'), new Date('2026-02-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 11–15 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 16–20  (Feb–Mar 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 16 — Pranshu HQ branch admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'branch2@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000031'), qty: 1 }, { prod: p('PRD00000028'), qty: 4 }],
    orderDate: rndDate(new Date('2026-02-16T08:00:00Z'), new Date('2026-02-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 17 — Mumbai central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000043'), qty: 1 }, { prod: p('PRD00000019'), qty: 8 }],
    orderDate: rndDate(new Date('2026-02-18T08:00:00Z'), new Date('2026-02-25T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 18 — Nexus HQ branch admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000015'), qty: 2 }, { prod: p('PRD00000047'), qty: 6 }],
    orderDate: rndDate(new Date('2026-02-20T08:00:00Z'), new Date('2026-02-27T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 19 — Hyderabad central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000001'), qty: 12 }, { prod: p('PRD00000004'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-01T08:00:00Z'), new Date('2026-03-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 20 — Nexus Indore branch admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000026'), qty: 5 }, { prod: p('PRD00000037'), qty: 6 }],
    orderDate: rndDate(new Date('2026-03-03T08:00:00Z'), new Date('2026-03-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 16–20 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 21–25  (Mar 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 21 — Pranshu HQ central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000034'), qty: 1 }, { prod: p('PRD00000002'), qty: 10 }],
    orderDate: rndDate(new Date('2026-03-05T08:00:00Z'), new Date('2026-03-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 22 — Mumbai central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000006'), qty: 2 }, { prod: p('PRD00000041'), qty: 5 }],
    orderDate: rndDate(new Date('2026-03-07T08:00:00Z'), new Date('2026-03-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 23 — Nexus HQ central admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000011'), qty: 3 }, { prod: p('PRD00000046'), qty: 8 }],
    orderDate: rndDate(new Date('2026-03-10T08:00:00Z'), new Date('2026-03-17T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 24 — Hyderabad branch admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000003'), qty: 6 }, { prod: p('PRD00000048'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-12T08:00:00Z'), new Date('2026-03-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 25 — Nexus Indore central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000010'), qty: 1 }, { prod: p('PRD00000020'), qty: 5 }],
    orderDate: rndDate(new Date('2026-03-14T08:00:00Z'), new Date('2026-03-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 21–25 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 26–30  (Mar–Apr 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 26 — Pranshu HQ branch admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000016'), qty: 8 }, { prod: p('PRD00000021'), qty: 12 }],
    orderDate: rndDate(new Date('2026-03-18T08:00:00Z'), new Date('2026-03-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 27 — Nexus HQ branch admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000050'), qty: 2 }, { prod: p('PRD00000036'), qty: 6 }],
    orderDate: rndDate(new Date('2026-03-20T08:00:00Z'), new Date('2026-03-27T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 28 — Mumbai branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000009'), qty: 5 }, { prod: p('PRD00000042'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-01T08:00:00Z'), new Date('2026-04-08T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 29 — Hyderabad central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000012'), qty: 2 }, { prod: p('PRD00000039'), qty: 5 }],
    orderDate: rndDate(new Date('2026-04-03T08:00:00Z'), new Date('2026-04-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 30 — Nexus Indore branch admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000049'), qty: 4 }, { prod: p('PRD00000017'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-05T08:00:00Z'), new Date('2026-04-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 26–30 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 31–35  (Apr 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 31 — Pranshu HQ central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000004'), qty: 6 }, { prod: p('PRD00000033'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-07T08:00:00Z'), new Date('2026-04-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 32 — Mumbai central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000029'), qty: 2 }, { prod: p('PRD00000023'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-09T08:00:00Z'), new Date('2026-04-16T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 33 — Nexus HQ central admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000045'), qty: 1 }, { prod: p('PRD00000038'), qty: 4 }],
    orderDate: rndDate(new Date('2026-04-11T08:00:00Z'), new Date('2026-04-18T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 34 — Hyderabad central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000032'), qty: 4 }, { prod: p('PRD00000027'), qty: 3 }],
    orderDate: rndDate(new Date('2026-04-14T08:00:00Z'), new Date('2026-04-21T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 35 — Nexus Indore central admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000025'), qty: 3 }, { prod: p('PRD00000047'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-16T08:00:00Z'), new Date('2026-04-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 31–35 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 36–40  (Apr–May 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 36 — Pranshu HQ branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch2@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000007'), qty: 5 }, { prod: p('PRD00000022'), qty: 8 }],
    orderDate: rndDate(new Date('2026-04-20T08:00:00Z'), new Date('2026-04-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 37 — Mumbai branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branchweb@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000008'), qty: 3 }, { prod: p('PRD00000019'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-22T08:00:00Z'), new Date('2026-04-29T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 38 — Nexus HQ central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000013'), qty: 4 }, { prod: p('PRD00000016'), qty: 8 }],
    orderDate: rndDate(new Date('2026-05-02T08:00:00Z'), new Date('2026-05-09T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 39 — Hyderabad branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000001'), qty: 10 }, { prod: p('PRD00000028'), qty: 3 }],
    orderDate: rndDate(new Date('2026-05-05T08:00:00Z'), new Date('2026-05-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 40 — Nexus Indore branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000030'), qty: 3 }, { prod: p('PRD00000005'), qty: 20 }],
    orderDate: rndDate(new Date('2026-05-07T08:00:00Z'), new Date('2026-05-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 36–40 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 41–45  (May 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 41 — Pranshu HQ central admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000031'), qty: 1 }, { prod: p('PRD00000041'), qty: 5 }],
    orderDate: rndDate(new Date('2026-05-10T08:00:00Z'), new Date('2026-05-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 42 — Mumbai central admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000040'), qty: 2 }, { prod: p('PRD00000024'), qty: 3 }],
    orderDate: rndDate(new Date('2026-05-12T08:00:00Z'), new Date('2026-05-19T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 43 — Nexus HQ branch admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000015'), qty: 1 }, { prod: p('PRD00000020'), qty: 6 }],
    orderDate: rndDate(new Date('2026-05-14T08:00:00Z'), new Date('2026-05-21T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 44 — Hyderabad central admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000011'), qty: 2 }, { prod: p('PRD00000037'), qty: 6 }],
    orderDate: rndDate(new Date('2026-05-16T08:00:00Z'), new Date('2026-05-23T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 45 — Nexus Indore central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000026'), qty: 4 }, { prod: p('PRD00000036'), qty: 6 }],
    orderDate: rndDate(new Date('2026-05-18T08:00:00Z'), new Date('2026-05-25T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 41–45 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 46–50  (May–Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 46 — Pranshu HQ branch admin · Sharma Suppliers · May
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000014'), qty: 1 }, { prod: p('PRD00000021'), qty: 10 }],
    orderDate: rndDate(new Date('2026-05-20T08:00:00Z'), new Date('2026-05-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 47 — Mumbai branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000043'), qty: 1 }, { prod: p('PRD00000005'), qty: 15 }],
    orderDate: rndDate(new Date('2026-05-22T08:00:00Z'), new Date('2026-05-29T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 48 — Nexus HQ central admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000034'), qty: 1 }, { prod: p('PRD00000046'), qty: 6 }],
    orderDate: rndDate(new Date('2026-05-24T08:00:00Z'), new Date('2026-05-31T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 49 — Hyderabad branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branchhyd2@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000002'), qty: 12 }, { prod: p('PRD00000048'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-01T08:00:00Z'), new Date('2026-06-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 50 — Nexus Indore branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000022'), qty: 6 }, { prod: p('PRD00000039'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-03T08:00:00Z'), new Date('2026-06-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 46–50 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 51–55  (Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 51 — Pranshu HQ central admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000035'), qty: 1 }, { prod: p('PRD00000016'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-05T08:00:00Z'), new Date('2026-06-12T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 52 — Mumbai central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000009'), qty: 4 }, { prod: p('PRD00000042'), qty: 6 }],
    orderDate: rndDate(new Date('2026-06-07T08:00:00Z'), new Date('2026-06-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 53 — Nexus HQ branch admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000050'), qty: 2 }, { prod: p('PRD00000017'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-09T08:00:00Z'), new Date('2026-06-16T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 54 — Hyderabad central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000003'), qty: 5 }, { prod: p('PRD00000033'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-11T08:00:00Z'), new Date('2026-06-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 55 — Nexus Indore central admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000049'), qty: 5 }, { prod: p('PRD00000038'), qty: 3 }],
    orderDate: rndDate(new Date('2026-06-13T08:00:00Z'), new Date('2026-06-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 51–55 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 56–60  (Jun 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 56 — Pranshu HQ branch admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'branch2@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000031'), qty: 2 }, { prod: p('PRD00000027'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-15T08:00:00Z'), new Date('2026-06-22T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 57 — Mumbai branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branchweb@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000006'), qty: 2 }, { prod: p('PRD00000019'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-17T08:00:00Z'), new Date('2026-06-24T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 58 — Nexus HQ central admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000044'), qty: 2 }, { prod: p('PRD00000036'), qty: 6 }],
    orderDate: rndDate(new Date('2026-06-19T08:00:00Z'), new Date('2026-06-26T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 59 — Hyderabad branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000026'), qty: 5 }, { prod: p('PRD00000018'), qty: 6 }],
    orderDate: rndDate(new Date('2026-06-21T08:00:00Z'), new Date('2026-06-28T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 60 — Nexus Indore branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000007'), qty: 5 }, { prod: p('PRD00000032'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-23T08:00:00Z'), new Date('2026-06-30T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 56–60 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 61–65  (Jun–Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 61 — Pranshu HQ central admin · Gupta Office · Jun
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000010'), qty: 1 }, { prod: p('PRD00000023'), qty: 6 }],
    orderDate: rndDate(new Date('2026-06-25T08:00:00Z'), new Date('2026-07-02T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 62 — Mumbai central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000029'), qty: 2 }, { prod: p('PRD00000041'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-01T08:00:00Z'), new Date('2026-07-06T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 63 — Nexus HQ central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000011'), qty: 3 }, { prod: p('PRD00000020'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-02T08:00:00Z'), new Date('2026-07-07T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 64 — Hyderabad central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000008'), qty: 4 }, { prod: p('PRD00000047'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-03T08:00:00Z'), new Date('2026-07-08T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 65 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000024'), qty: 3 }, { prod: p('PRD00000037'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-04T08:00:00Z'), new Date('2026-07-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 61–65 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 66–70  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 66 — Pranshu HQ branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000004'), qty: 5 }, { prod: p('PRD00000021'), qty: 10 }],
    orderDate: rndDate(new Date('2026-07-05T08:00:00Z'), new Date('2026-07-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 67 — Mumbai branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000030'), qty: 3 }, { prod: p('PRD00000005'), qty: 20 }],
    orderDate: rndDate(new Date('2026-07-06T08:00:00Z'), new Date('2026-07-11T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 68 — Nexus HQ branch admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000045'), qty: 1 }, { prod: p('PRD00000046'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-07T08:00:00Z'), new Date('2026-07-12T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 69 — Hyderabad branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branchhyd2@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000001'), qty: 10 }, { prod: p('PRD00000028'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-08T08:00:00Z'), new Date('2026-07-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 70 — Nexus Indore branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000033'), qty: 8 }, { prod: p('PRD00000025'), qty: 2 }],
    orderDate: rndDate(new Date('2026-07-09T08:00:00Z'), new Date('2026-07-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 66–70 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 71–75  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 71 — Pranshu HQ central admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000043'), qty: 2 }, { prod: p('PRD00000022'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-10T08:00:00Z'), new Date('2026-07-14T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 72 — Mumbai central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000007'), qty: 4 }, { prod: p('PRD00000032'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-11T08:00:00Z'), new Date('2026-07-15T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 73 — Nexus HQ central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000013'), qty: 4 }, { prod: p('PRD00000039'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-12T08:00:00Z'), new Date('2026-07-16T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 74 — Hyderabad central admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000009'), qty: 5 }, { prod: p('PRD00000042'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-13T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 75 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000048'), qty: 4 }, { prod: p('PRD00000017'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 71–75 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 76–80  (Jul 2026 · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 76 — Pranshu HQ branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'branch2@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000002'), qty: 15 }, { prod: p('PRD00000027'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 77 — Mumbai branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branchweb@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000040'), qty: 2 }, { prod: p('PRD00000024'), qty: 3 }],
    orderDate: rndDate(new Date('2026-07-14T08:00:00Z'), new Date('2026-07-17T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 78 — Nexus HQ branch admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000015'), qty: 1 }, { prod: p('PRD00000038'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-15T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 79 — Hyderabad branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000012'), qty: 2 }, { prod: p('PRD00000016'), qty: 8 }],
    orderDate: rndDate(new Date('2026-07-15T08:00:00Z'), new Date('2026-07-18T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 80 — Nexus Indore branch admin · Gupta Office · Jul
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000031'), qty: 1 }, { prod: p('PRD00000041'), qty: 5 }],
    orderDate: rndDate(new Date('2026-07-16T08:00:00Z'), new Date('2026-07-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 76–80 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 81–85  (Feb–Mar 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 81 — Pranshu HQ central admin · Gupta Office · Feb
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000006'), qty: 3 }, { prod: p('PRD00000033'), qty: 10 }],
    orderDate: rndDate(new Date('2026-02-03T08:00:00Z'), new Date('2026-02-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 82 — Mumbai central admin · Sharma Suppliers · Feb
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000008'), qty: 3 }, { prod: p('PRD00000023'), qty: 5 }],
    orderDate: rndDate(new Date('2026-02-07T08:00:00Z'), new Date('2026-02-14T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 83 — Nexus HQ central admin · Capital Facilities · Mar
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000014'), qty: 2 }, { prod: p('PRD00000036'), qty: 8 }],
    orderDate: rndDate(new Date('2026-03-02T08:00:00Z'), new Date('2026-03-09T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 84 — Hyderabad central admin · Sharma Suppliers · Mar
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000044'), qty: 1 }, { prod: p('PRD00000018'), qty: 8 }],
    orderDate: rndDate(new Date('2026-03-06T08:00:00Z'), new Date('2026-03-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 85 — Nexus Indore central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000009'), qty: 6 }, { prod: p('PRD00000022'), qty: 8 }],
    orderDate: rndDate(new Date('2026-03-09T08:00:00Z'), new Date('2026-03-16T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 81–85 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 86–90  (Apr–May 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 86 — Pranshu HQ branch admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'branch@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000001'), qty: 8 }, { prod: p('PRD00000019'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-02T08:00:00Z'), new Date('2026-04-09T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 87 — Mumbai branch admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'branch1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000030'), qty: 4 }, { prod: p('PRD00000004'), qty: 5 }],
    orderDate: rndDate(new Date('2026-04-05T08:00:00Z'), new Date('2026-04-12T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 88 — Nexus HQ branch admin · Capital Facilities · Apr
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000035'), qty: 1 }, { prod: p('PRD00000047'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-08T08:00:00Z'), new Date('2026-04-15T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 89 — Hyderabad branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branchhyd2@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000029'), qty: 2 }, { prod: p('PRD00000005'), qty: 15 }],
    orderDate: rndDate(new Date('2026-05-03T08:00:00Z'), new Date('2026-05-10T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 90 — Nexus Indore branch admin · Capital Facilities · May
  await createOrder({
    placedByEmail: 'meena@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000050'), qty: 2 }, { prod: p('PRD00000016'), qty: 8 }],
    orderDate: rndDate(new Date('2026-05-06T08:00:00Z'), new Date('2026-05-13T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 86–90 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 91–95  (Jan–Apr 2026 backfill · all entities · mixed vendors)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 91 — Pranshu HQ central admin · Sharma Suppliers · Jan
  await createOrder({
    placedByEmail: 'central@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000013'), qty: 3 }, { prod: p('PRD00000046'), qty: 6 }],
    orderDate: rndDate(new Date('2026-01-22T08:00:00Z'), new Date('2026-01-29T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 92 — Nexus HQ central admin · Capital Facilities · Feb
  await createOrder({
    placedByEmail: 'vikram@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000045'), qty: 1 }, { prod: p('PRD00000020'), qty: 6 }],
    orderDate: rndDate(new Date('2026-02-23T08:00:00Z'), new Date('2026-03-02T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 93 — Hyderabad central admin · Gupta Office · Mar
  await createOrder({
    placedByEmail: 'centralhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000007'), qty: 6 }, { prod: p('PRD00000041'), qty: 4 }],
    orderDate: rndDate(new Date('2026-03-20T08:00:00Z'), new Date('2026-03-27T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 94 — Nexus Indore central admin · Sharma Suppliers · Apr
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000043'), qty: 1 }, { prod: p('PRD00000037'), qty: 6 }],
    orderDate: rndDate(new Date('2026-04-17T08:00:00Z'), new Date('2026-04-24T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 95 — Mumbai central admin · Gupta Office · Apr
  await createOrder({
    placedByEmail: 'central1@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000010'), qty: 1 }, { prod: p('PRD00000028'), qty: 4 }],
    orderDate: rndDate(new Date('2026-04-25T08:00:00Z'), new Date('2026-05-02T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  console.log('📦 Orders 91–95 seeded');

  // ══════════════════════════════════════════════════════════════════════════
  // ORDERS 96–100  (May–Jul 2026 · all entities · mixed vendors · FINAL)
  // ══════════════════════════════════════════════════════════════════════════

  // Order 96 — Pranshu HQ branch admin · Gupta Office · May
  await createOrder({
    placedByEmail: 'branch2@pranshu.com',
    custId: pranshuMain._id, branchId: null, hqId: pranshuMain._id,
    billingEntity: pranshuMain,
    vendor: guptaOfficeVendor,
    lines: [{ prod: p('PRD00000003'), qty: 6 }, { prod: p('PRD00000021'), qty: 10 }],
    orderDate: rndDate(new Date('2026-05-26T08:00:00Z'), new Date('2026-06-02T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 97 — Mumbai branch admin · Sharma Suppliers · Jun
  await createOrder({
    placedByEmail: 'branchweb@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuMumbai._id, hqId: pranshuMain._id,
    billingEntity: pranshuMumbai,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000040'), qty: 2 }, { prod: p('PRD00000019'), qty: 8 }],
    orderDate: rndDate(new Date('2026-06-28T08:00:00Z'), new Date('2026-07-03T18:00:00Z')),
    paymentTerms: 'Immediate'
  });

  // Order 98 — Nexus HQ branch admin · Capital Facilities · Jun
  await createOrder({
    placedByEmail: 'anita@nexustrading.in',
    custId: nexusMain._id, branchId: null, hqId: nexusMain._id,
    billingEntity: nexusMain,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000026'), qty: 5 }, { prod: p('PRD00000038'), qty: 4 }],
    orderDate: rndDate(new Date('2026-06-29T08:00:00Z'), new Date('2026-07-04T18:00:00Z')),
    paymentTerms: 'Net 45'
  });

  // Order 99 — Hyderabad branch admin · Sharma Suppliers · Jul
  await createOrder({
    placedByEmail: 'branchhyd@pranshu.com',
    custId: pranshuMain._id, branchId: pranshuHyderabad._id, hqId: pranshuMain._id,
    billingEntity: pranshuHyderabad,
    vendor: sharmaSuppliersVendor,
    lines: [{ prod: p('PRD00000002'), qty: 10 }, { prod: p('PRD00000048'), qty: 4 }],
    orderDate: rndDate(new Date('2026-07-16T08:00:00Z'), new Date('2026-07-19T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  // Order 100 — Nexus Indore central admin · Capital Facilities · Jul
  await createOrder({
    placedByEmail: 'rohit@nexustrading.in',
    custId: nexusMain._id, branchId: nexusIndore._id, hqId: nexusMain._id,
    billingEntity: nexusIndore,
    vendor: capitalFacilitiesVendor,
    lines: [{ prod: p('PRD00000011'), qty: 2 }, { prod: p('PRD00000046'), qty: 6 }],
    orderDate: rndDate(new Date('2026-07-17T08:00:00Z'), new Date('2026-07-20T18:00:00Z')),
    paymentTerms: 'Net 30'
  });

  console.log('📦 Orders 96–100 seeded — ALL 100 ORDERS DONE 🎉');

  console.log('\n✅ Seed complete!\n');
  console.log(`  Categories: ${await Category.countDocuments()}`);
  console.log(`  Products: ${await Product.countDocuments()}`);
  console.log(`  Customers: ${await Customer.countDocuments()} (2 main + 3 branches)`);
  console.log(`  Users: ${await User.countDocuments()}`);
  console.log(`  Vendors: ${await Vendor.countDocuments()}`);
  console.log(`  Vendor Mappings: ${await VendorMapping.countDocuments()}`);
  console.log(`  Invoice Settings: ${await InvoiceSetting.countDocuments()}`);
  console.log(`  Catalog mappings: ${await CustomerProductCatalog.countDocuments()}`);
  console.log('Escrow Wallets: 8 (3 vendors + 3 Pranshu + 2 Nexus)');
  // ══════════════════════════════════════════════════════════════════════════
  // POST-SEED: Create one ClientPayment per consolidated invoice
  // ══════════════════════════════════════════════════════════════════════════
  // Only create payments for closed cycles — dueDate has passed as of seed date (20 Jul 2026)
  // Open cycles (dueDate in the future) are still accumulating orders; payment generates when cycle closes.
  const SEED_TODAY = new Date('2026-07-20T18:00:00.000Z');
  const consolidatedInvoices = await Invoice.find({
    invoiceType: 'consolidated',
    isVendorInvoice: { $ne: true },
    dueDate: { $lte: SEED_TODAY }
  });
  for (const ci of consolidatedInvoices) {
    const grandTotal = ci.amount || ci.totals?.grandTotal || 0;
    const taxable    = ci.totals?.taxableAmount || ci.totals?.subtotal || 0;
    const gstAmount  = ci.totals?.gstTotal || 0;

    // Compute vendor cost from actual product base prices
    let totalVendorCost = 0;
    for (const item of (ci.items || [])) {
      const prod = item.productId ? allProducts.find(p => p._id.toString() === item.productId.toString()) : null;
      const basePrice = prod?.pricing?.basePrice || item.unitPrice || 0;
      totalVendorCost += basePrice * (item.quantity || 1);
    }
    totalVendorCost = parseFloat(totalVendorCost.toFixed(2));

    let vendorPrice, margin;
    if (totalVendorCost > 0 && totalVendorCost <= taxable) {
      vendorPrice = totalVendorCost;
      margin      = parseFloat((taxable - vendorPrice).toFixed(2));
    } else {
      // Fallback: no product data or data mismatch
      vendorPrice = parseFloat((taxable * 0.85).toFixed(2));
      margin      = parseFloat((taxable * 0.15).toFixed(2));
    }

    await ClientPayment.create({
      consolidatedInvoiceId: ci._id,
      orderIds: ci.orderIds || [],
      customerId: ci.customerId,
      branchId: ci.branchId || null,
      vendorPrice,
      marginApplied: margin,
      tradeNxtPrice: taxable,
      gstAmount,
      totalDue: grandTotal,
      status: 'invoiced',
      dueDate: ci.dueDate,
      notes: `Payment for consolidated invoice ${ci.invoiceNumber}`
    });
  }
  console.log(`✅ ClientPayments created: ${consolidatedInvoices.length} (one per consolidated invoice)`);

  console.log(`  Budgets: ${await Budget.countDocuments()}`);
  console.log(`  Orders: ${await Order.countDocuments()}`);
  console.log(`  Invoices (single client): ${await Invoice.countDocuments({ invoiceType: 'single', isVendorInvoice: { $ne: true } })}`);
  console.log(`  Invoices (consolidated):  ${await Invoice.countDocuments({ invoiceType: 'consolidated' })}`);
  console.log(`  Invoices (vendor):        ${await Invoice.countDocuments({ isVendorInvoice: true })}`);
  console.log(`  Delivery Challans: ${await DeliveryChallan.countDocuments()}`);
  console.log(`  Client Payments:   ${await ClientPayment.countDocuments()}`);
  console.log(`  Vendor Orders (POs): ${await VendorOrder.countDocuments()}`);
  console.log(`  Vendor Payments:     ${await VendorPayment.countDocuments()}`);
  console.log(`  Wallet Transactions: ${await WalletTransaction.countDocuments()}`);
  console.log('\n🔐 All passwords: password123');
  console.log('   Super Admin:        admin@tradenxt.com');
  console.log("   --- Pranshu's Company ---");
  console.log('   Central HQ:         central@pranshu.com');
  console.log('   Branch HQ:          branch@pranshu.com / branch2@pranshu.com');
  console.log('   Mumbai Central:     central1@pranshu.com');
  console.log('   Mumbai Branch:      branch1@pranshu.com / branchweb@pranshu.com');
  console.log('   Hyderabad Central:  centralhyd@pranshu.com');
  console.log('   Hyderabad Branch:   branchhyd@pranshu.com / branchhyd2@pranshu.com');
  console.log('   --- Nexus Trading Co. ---');
  console.log('   Central HQ (Delhi): vikram@nexustrading.in');
  console.log('   Branch HQ (Delhi):  anita@nexustrading.in');
  console.log('   Indore Central:     rohit@nexustrading.in');
  console.log('   Indore Branch:      meena@nexustrading.in');
  console.log('   --- Vendors ---');
  console.log('   Sharma Suppliers:          vendor2@pranshu.com (username: tradenxt-ven-00000001)');
  console.log('   Gupta Office Solutions:    rajesh@guptaoffice.in (username: tradenxt-ven-00000002)');
  console.log('   Capital Facilities Svc:    manish@capitalfacilities.co.in (username: tradenxt-ven-00000003)\n');

  await mongoose.disconnect();
};

run().catch(e => { console.error('❌', e); process.exit(1); });

