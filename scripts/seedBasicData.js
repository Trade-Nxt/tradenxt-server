/**
 * Seed script - seeds basic data (no orders, invoices, or payments).
 * Run: npm run seed:basic
 */
require('dotenv').config();
const mongoose = require('mongoose');

if (process.env.NODE_ENV === 'production') {
  console.error('âŒ Seed script is blocked in production. Exiting.');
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
  console.log('âœ… Connected to MongoDB');

  await Promise.all([User.deleteMany({}), Customer.deleteMany({}), Category.deleteMany({}), Product.deleteMany({}), CustomerProductCatalog.deleteMany({}), Vendor.deleteMany({}), VendorMapping.deleteMany({}), InvoiceSetting.deleteMany({}), EscrowWallet.deleteMany({}), Budget.deleteMany({})]);
  console.log('ðŸ—‘ï¸  Cleared existing data');

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // CATEGORIES (10)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const categories = await Category.create([
    { categoryId: 'OF-0001', level1MainCategory: 'Office Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Pens & Markers', hsnCode: '96081000' },
    { categoryId: 'OF-0002', level1MainCategory: 'Office Supplies', level2SubCategory: 'Paper Products', level3ProductType: 'Copier Paper & Notebooks', hsnCode: '48201000' },
    { categoryId: 'IT-0001', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Peripherals', level3ProductType: 'Keyboards & Mice', hsnCode: '84716060' },
    { categoryId: 'IT-0002', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Storage Devices', level3ProductType: 'USB Drives & SSDs', hsnCode: '84717020' },
    { categoryId: 'FN-0001', level1MainCategory: 'Furniture', level2SubCategory: 'Seating', level3ProductType: 'Office Chairs', hsnCode: '94013000' },
    { categoryId: 'FN-0002', level1MainCategory: 'Furniture', level2SubCategory: 'Desks & Tables', level3ProductType: 'Work Desks', hsnCode: '94033000' },
    { categoryId: 'CL-0001', level1MainCategory: 'Cleaning & Hygiene', level2SubCategory: 'Cleaning Agents', level3ProductType: 'Surface Cleaners', hsnCode: '34022000' },
    { categoryId: 'CL-0002', level1MainCategory: 'Cleaning & Hygiene', level2SubCategory: 'Disposables', level3ProductType: 'Tissue & Wipes', hsnCode: '48182000' },
    { categoryId: 'PK-0001', level1MainCategory: 'Packaging', level2SubCategory: 'Tapes & Adhesives', level3ProductType: 'Packaging Tapes', hsnCode: '39191000' },
    { categoryId: 'SF-0001', level1MainCategory: 'Safety & PPE', level2SubCategory: 'Hand Protection', level3ProductType: 'Gloves', hsnCode: '40151900' }
  ]);

  console.log(`ðŸ“‚ Categories: ${categories.length}`);

  // Helper to find category _id by categoryId
  const catId = (code) => categories.find(c => c.categoryId === code)._id;

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // PRODUCTS (50) â€” batch 1 of 5 (products 1â€“10)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const products = await Product.create([
    { sku: 'PRD0001', name: 'Cello Butterflow Ball Pen (Blue) - Pack of 10', categoryId: catId('OF-0001'), brand: 'Cello', pricing: { basePrice: 120, mrp: 150, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 10, packLabel: '10 Pens', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0002', name: 'Pilot V7 Hi-Tecpoint Pen (Black)', categoryId: catId('OF-0001'), brand: 'Pilot', pricing: { basePrice: 85, mrp: 100, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0003', name: 'Camlin Permanent Marker (Black) - Pack of 5', categoryId: catId('OF-0001'), brand: 'Camlin', pricing: { basePrice: 175, mrp: 200, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 5, packLabel: '5 Markers', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0004', name: 'JK Copier A4 Paper 75 GSM (500 Sheets)', categoryId: catId('OF-0002'), brand: 'JK Paper', pricing: { basePrice: 310, mrp: 375, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 Sheets', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0005', name: 'Classmate Spiral Notebook 200 Pages (Single Line)', categoryId: catId('OF-0002'), brand: 'Classmate', pricing: { basePrice: 65, mrp: 80, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'piece', minOrderQty: 10, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0006', name: 'Logitech MK270 Wireless Keyboard & Mouse Combo', categoryId: catId('IT-0001'), brand: 'Logitech', pricing: { basePrice: 1595, mrp: 1995, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'set', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0007', name: 'HP Wired USB Keyboard KM100', categoryId: catId('IT-0001'), brand: 'HP', pricing: { basePrice: 450, mrp: 599, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0008', name: 'Logitech M235 Wireless Mouse', categoryId: catId('IT-0001'), brand: 'Logitech', pricing: { basePrice: 895, mrp: 1095, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0009', name: 'SanDisk Ultra 64GB USB 3.0 Flash Drive', categoryId: catId('IT-0002'), brand: 'SanDisk', pricing: { basePrice: 420, mrp: 550, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0010', name: 'Samsung 870 EVO 500GB SATA SSD', categoryId: catId('IT-0002'), brand: 'Samsung', pricing: { basePrice: 3200, mrp: 3999, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 11â€“20 (Furniture + Cleaning)
  const products2 = await Product.create([
    { sku: 'PRD0011', name: 'Green Soul Jupiter Superb Office Chair (Black)', categoryId: catId('FN-0001'), brand: 'Green Soul', pricing: { basePrice: 8999, mrp: 12999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0012', name: 'INNOWIN Jazz Ergonomic Mesh Chair', categoryId: catId('FN-0001'), brand: 'INNOWIN', pricing: { basePrice: 6500, mrp: 7999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0013', name: 'Nilkamal Scoop Mid-Back Visitor Chair', categoryId: catId('FN-0001'), brand: 'Nilkamal', pricing: { basePrice: 3200, mrp: 3999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0014', name: 'Featherlite Optima 1500mm Office Desk (Walnut)', categoryId: catId('FN-0002'), brand: 'Featherlite', pricing: { basePrice: 11500, mrp: 14500, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0015', name: 'Godrej Interio Caliber 1200mm Work Desk', categoryId: catId('FN-0002'), brand: 'Godrej Interio', pricing: { basePrice: 8750, mrp: 10999, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0016', name: 'Lizol Disinfectant Surface Cleaner (Pine) 2L', categoryId: catId('CL-0001'), brand: 'Lizol', pricing: { basePrice: 285, mrp: 340, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0017', name: 'Harpic Bathroom Cleaner (Lemon) 1L', categoryId: catId('CL-0001'), brand: 'Harpic', pricing: { basePrice: 155, mrp: 189, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0018', name: 'Colin Glass & Surface Cleaner 500ml', categoryId: catId('CL-0001'), brand: 'Colin', pricing: { basePrice: 95, mrp: 120, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0019', name: 'Kleenex Facial Tissue Box (200 Pulls)', categoryId: catId('CL-0002'), brand: 'Kleenex', pricing: { basePrice: 175, mrp: 210, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'box', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0020', name: 'Scotch-Brite Disinfecting Wipes (Pack of 75)', categoryId: catId('CL-0002'), brand: 'Scotch-Brite', pricing: { basePrice: 220, mrp: 275, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 75, packLabel: '75 Wipes', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 21â€“30 (Packaging + Safety + more Office/IT)
  const products3 = await Product.create([
    { sku: 'PRD0021', name: 'BOPP Self-Adhesive Packaging Tape 48mm x 65m (Brown)', categoryId: catId('PK-0001'), brand: 'Superfix', pricing: { basePrice: 42, mrp: 55, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'roll', minOrderQty: 12, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0022', name: '3M Scotch Heavy Duty Shipping Tape 50mm x 50m', categoryId: catId('PK-0001'), brand: '3M', pricing: { basePrice: 135, mrp: 165, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'roll', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0023', name: 'Wonder Cello Tape Transparent 18mm x 30m (Pack of 8)', categoryId: catId('PK-0001'), brand: 'Wonder', pricing: { basePrice: 110, mrp: 140, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'pack', packSize: 8, packLabel: '8 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0024', name: 'Karam HS-01 Latex Examination Gloves (Box of 100)', categoryId: catId('SF-0001'), brand: 'Karam', pricing: { basePrice: 380, mrp: 450, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'box', packSize: 100, packLabel: '100 Gloves', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0025', name: 'Honeywell Nitrile Disposable Gloves (Box of 100)', categoryId: catId('SF-0001'), brand: 'Honeywell', pricing: { basePrice: 520, mrp: 650, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'box', packSize: 100, packLabel: '100 Gloves', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0026', name: 'Ansell HyFlex Cut-Resistant Gloves (Pair)', categoryId: catId('SF-0001'), brand: 'Ansell', pricing: { basePrice: 340, mrp: 420, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pair', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0027', name: 'Faber-Castell Highlighter Set (6 Colors)', categoryId: catId('OF-0001'), brand: 'Faber-Castell', pricing: { basePrice: 195, mrp: 240, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'set', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0028', name: 'Luxor White Board Marker (Pack of 10 - Assorted)', categoryId: catId('OF-0001'), brand: 'Luxor', pricing: { basePrice: 250, mrp: 300, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 10, packLabel: '10 Markers', packUom: 'piece', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0029', name: 'ASUS Marshmallow Wireless Keyboard KW100', categoryId: catId('IT-0001'), brand: 'ASUS', pricing: { basePrice: 2499, mrp: 2999, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0030', name: 'Kingston DataTraveler 128GB USB 3.2 Flash Drive', categoryId: catId('IT-0002'), brand: 'Kingston', pricing: { basePrice: 650, mrp: 799, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 31â€“40 (mixed categories)
  const products4 = await Product.create([
    { sku: 'PRD0031', name: 'Crucial BX500 1TB SATA SSD', categoryId: catId('IT-0002'), brand: 'Crucial', pricing: { basePrice: 4800, mrp: 5699, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0032', name: 'Double A A4 Paper 80 GSM (500 Sheets)', categoryId: catId('OF-0002'), brand: 'Double A', pricing: { basePrice: 350, mrp: 420, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'pack', packSize: 500, packLabel: '500 Sheets', packUom: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0033', name: 'Sundaram A4 Ruled Register 200 Pages', categoryId: catId('OF-0002'), brand: 'Sundaram', pricing: { basePrice: 95, mrp: 120, gstRate: 12, hsnCode: '48201000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0034', name: 'Wipro Furniture Adjustable Standing Desk 1400mm', categoryId: catId('FN-0002'), brand: 'Wipro Furniture', pricing: { basePrice: 18500, mrp: 22999, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0035', name: 'Green Soul Vienna Pro Ergonomic Chair (Grey)', categoryId: catId('FN-0001'), brand: 'Green Soul', pricing: { basePrice: 14999, mrp: 18999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0036', name: 'Domex Fresh Guard Disinfectant Floor Cleaner 2L', categoryId: catId('CL-0001'), brand: 'Domex', pricing: { basePrice: 245, mrp: 299, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0037', name: 'Himalaya Pure Hands Sanitizer 500ml', categoryId: catId('CL-0001'), brand: 'Himalaya', pricing: { basePrice: 165, mrp: 199, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 6, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0038', name: 'Origami So Soft Toilet Roll (Pack of 12)', categoryId: catId('CL-0002'), brand: 'Origami', pricing: { basePrice: 320, mrp: 399, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 12, packLabel: '12 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0039', name: 'Dettol Antiseptic Wipes (Pack of 80)', categoryId: catId('CL-0002'), brand: 'Dettol', pricing: { basePrice: 195, mrp: 240, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 80, packLabel: '80 Wipes', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0040', name: 'Logitech Pebble Mouse 2 M750 (Graphite)', categoryId: catId('IT-0001'), brand: 'Logitech', pricing: { basePrice: 2195, mrp: 2699, gstRate: 18, hsnCode: '84716060' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  // Products 41â€“50 (mixed categories)
  const products5 = await Product.create([
    { sku: 'PRD0041', name: 'Zebra Sarasa Clip Gel Pen 0.5mm (Pack of 5 - Blue)', categoryId: catId('OF-0001'), brand: 'Zebra', pricing: { basePrice: 275, mrp: 325, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'pack', packSize: 5, packLabel: '5 Pens', packUom: 'piece', minOrderQty: 3, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0042', name: 'Uniball Signo 207 Retractable Gel Pen (Black)', categoryId: catId('OF-0001'), brand: 'Uniball', pricing: { basePrice: 110, mrp: 140, gstRate: 18, hsnCode: '96081000' }, inventory: { unit: 'piece', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0043', name: 'WD Elements 1TB Portable External Hard Drive', categoryId: catId('IT-0002'), brand: 'Western Digital', pricing: { basePrice: 3400, mrp: 4199, gstRate: 18, hsnCode: '84717020' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0044', name: 'Featherlite Amaze Revolving Chair (Black Mesh)', categoryId: catId('FN-0001'), brand: 'Featherlite', pricing: { basePrice: 7200, mrp: 8999, gstRate: 18, hsnCode: '94013000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0045', name: 'Nilkamal Scintilla 1200mm Computer Table', categoryId: catId('FN-0002'), brand: 'Nilkamal', pricing: { basePrice: 5400, mrp: 6499, gstRate: 18, hsnCode: '94033000' }, inventory: { unit: 'piece', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0046', name: 'Savlon Hexa Advanced Hand Sanitizer 1L', categoryId: catId('CL-0001'), brand: 'Savlon', pricing: { basePrice: 210, mrp: 260, gstRate: 18, hsnCode: '34022000' }, inventory: { unit: 'bottle', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0047', name: 'Softouch Wet Wipes (Pack of 80)', categoryId: catId('CL-0002'), brand: 'Softouch', pricing: { basePrice: 140, mrp: 175, gstRate: 12, hsnCode: '48182000' }, inventory: { unit: 'pack', packSize: 80, packLabel: '80 Wipes', packUom: 'piece', minOrderQty: 4, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0048', name: 'Gumming Tape Brown 48mm x 50m (Pack of 6)', categoryId: catId('PK-0001'), brand: 'Superfix', pricing: { basePrice: 180, mrp: 220, gstRate: 18, hsnCode: '39191000' }, inventory: { unit: 'pack', packSize: 6, packLabel: '6 Rolls', packUom: 'roll', minOrderQty: 2, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0049', name: 'Midas Safety Heavy Duty Rubber Gloves (Pair)', categoryId: catId('SF-0001'), brand: 'Midas Safety', pricing: { basePrice: 185, mrp: 225, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pair', minOrderQty: 5, inStock: true, stockStatus: 'in_stock' }, isActive: true },
    { sku: 'PRD0050', name: 'Udyogi PU Coated Safety Gloves (Pack of 12 Pairs)', categoryId: catId('SF-0001'), brand: 'Udyogi', pricing: { basePrice: 720, mrp: 900, gstRate: 12, hsnCode: '40151900' }, inventory: { unit: 'pack', packSize: 12, packLabel: '12 Pairs', packUom: 'pair', minOrderQty: 1, inStock: true, stockStatus: 'in_stock' }, isActive: true },
  ]);

  const allProducts = [...products, ...products2, ...products3, ...products4, ...products5];
  console.log(`ðŸ“¦ Total Products: ${allProducts.length}`);

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // CUSTOMER 1 â€” Pranshu's Company (Indore HQ, Mumbai branch, Hyderabad branch)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const pranshuMain = await Customer.create({
    companyName: "Pranshu's Company",
    customerType: 'main_admin',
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

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // CUSTOMER 2 â€” Nexus Trading Co. (Delhi HQ, Indore branch)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const nexusMain = await Customer.create({
    companyName: 'Nexus Trading Co.',
    customerType: 'main_admin',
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

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // USERS
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const users = await User.create([
    // â”€â”€ Super Admin â”€â”€
    {
      email: 'admin@tradenxt.com',
      password: 'password123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      userType: 'super_admin',
      isActive: true
    },

    // â”€â”€ Pranshu's Company â€” HQ Users â”€â”€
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

    // â”€â”€ Pranshu's Company â€” Mumbai Branch Users â”€â”€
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

    // â”€â”€ Pranshu's Company â€” Hyderabad Branch Users â”€â”€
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

    // â”€â”€ Nexus Trading Co. â€” HQ Users (Delhi) â”€â”€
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

    // â”€â”€ Nexus Trading Co. â€” Indore Branch Users â”€â”€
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

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // CUSTOMER PRODUCT CATALOG â€” assign all products to all customers
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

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
  console.log(`ðŸ“Ž Catalog entries: ${catalogOps.length}`);

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // VENDOR â€” Sharma Suppliers (linked to Pranshu's Company)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const sharmaSuppliersVendor = await Vendor.create({
    companyName: 'Sharma Suppliers',
    brandName: 'Sharma Products',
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
    ownerClientId: pranshuMain._id,
    isActive: true
  });

  // Vendor Mapping â€” all categories, all-India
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

  // Vendor User â€” Sharma Suppliers (with credentials set)
  await User.create({
    email: 'vendor2@pranshu.com',
    username: 'pranshus-ven0001',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Akshay',
    lastName: 'Sharma',
    phone: '8567567674',
    role: 'vendor',
    userType: 'vendor',
    vendorId: sharmaSuppliersVendor._id,
    vendorClientId: pranshuMain._id,
    isActive: true
  });

  console.log(`ðŸ­ Vendor: ${sharmaSuppliersVendor.companyName} (${sharmaSuppliersVendor.vendorCode})`);
  console.log(`   Mapped to: ${pranshuMain.companyName} | All categories | All-India service`);
  console.log(`   Credentials set (password123)`);

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // VENDOR 2 â€” Gupta Office Solutions (linked to Pranshu's Company)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const guptaOfficeVendor = await Vendor.create({
    companyName: 'Gupta Office Solutions',
    brandName: 'GOS Enterprises',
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
    categories: [catId('OF-0001'), catId('OF-0002'), catId('IT-0001'), catId('IT-0002'), catId('PK-0001')],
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
    ownerClientId: pranshuMain._id,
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
    username: 'pranshus-ven0002',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Rajesh',
    lastName: 'Gupta',
    phone: '9425067891',
    role: 'vendor',
    userType: 'vendor',
    vendorId: guptaOfficeVendor._id,
    vendorClientId: pranshuMain._id,
    isActive: true
  });

  console.log(`ðŸ­ Vendor: ${guptaOfficeVendor.companyName} (${guptaOfficeVendor.vendorCode})`);
  console.log(`   Mapped to: ${pranshuMain.companyName} | 5 categories | MP + Rajasthan`);
  console.log(`   Credentials set (password123)`);

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // VENDOR 3 â€” Capital Facilities Services (linked to Nexus Trading Co.)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  const capitalFacilitiesVendor = await Vendor.create({
    companyName: 'Capital Facilities Services',
    brandName: 'CapFac',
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
    categories: [catId('CL-0001'), catId('CL-0002'), catId('PK-0001'), catId('SF-0001'), catId('FN-0001'), catId('FN-0002')],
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
    ownerClientId: nexusMain._id,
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
    username: 'nexus-ven0001',
    password: 'password123',
    passwordSetAt: new Date(),
    firstName: 'Manish',
    lastName: 'Tandon',
    phone: '9810456723',
    role: 'vendor',
    userType: 'vendor',
    vendorId: capitalFacilitiesVendor._id,
    vendorClientId: nexusMain._id,
    isActive: true
  });

  console.log(`ðŸ­ Vendor: ${capitalFacilitiesVendor.companyName} (${capitalFacilitiesVendor.vendorCode})`);
  console.log(`   Mapped to: ${nexusMain.companyName} | 6 categories | NCR region`);
  console.log(`   Credentials set (password123)`);
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // ESCROW WALLETS (5)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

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

  // Escrow Wallet for Pranshu's Company client
  await EscrowWallet.create({
    ownerType: 'client',
    ownerId: pranshuMain._id,
    ownerRef: 'Customer',
    ownerName: "Pranshu's Company",
    balance: 0,
    holdAmount: 0,
    isActive: true,
    bankAccounts: []
  });

  // Escrow Wallet for Nexus Trading Co. client
  await EscrowWallet.create({
    ownerType: 'client',
    ownerId: nexusMain._id,
    ownerRef: 'Customer',
    ownerName: 'Nexus Trading Co.',
    balance: 0,
    holdAmount: 0,
    isActive: true,
    bankAccounts: []
  });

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

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // INVOICE SETTINGS â€” one per customer/branch (no vendor link)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  await InvoiceSetting.create([
    { customerId: pranshuMain._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: pranshuMumbai._id, paymentTerms: 'Immediate', isActive: true },
    { customerId: pranshuHyderabad._id, paymentTerms: 'Net 30', isActive: true },
    { customerId: nexusMain._id, paymentTerms: 'Net 45', isActive: true },
    { customerId: nexusIndore._id, paymentTerms: 'Net 30', isActive: true }
  ]);

  console.log('ðŸ“‹ Invoice Settings: 5 (one per customer/branch)');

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

  console.log('ðŸ’° Escrow Wallets: 5 (3 vendors + 2 clients)');

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // BUDGETS (3)
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

  // Budget for Hyderabad branch (monthly, 1 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: pranshuHyderabad._id,
    budgetType: 'branch',
    parentBudgetId: null,
    allocatedAmount: 100000,
    usedAmount: 0,
    availableAmount: 100000,
    period: 'monthly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2026-08-07T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  // Budget for Mumbai branch (yearly, 2.5 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: pranshuMumbai._id,
    budgetType: 'branch',
    parentBudgetId: null,
    allocatedAmount: 250000,
    usedAmount: 0,
    availableAmount: 250000,
    period: 'yearly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2027-07-08T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  // Budget for HQ main (quarterly, 1.5 lakh)
  await Budget.create({
    customerId: pranshuMain._id,
    branchId: null,
    budgetType: 'main',
    parentBudgetId: null,
    allocatedAmount: 150000,
    usedAmount: 0,
    availableAmount: 150000,
    period: 'quarterly',
    startDate: new Date('2026-07-08T00:00:00.000Z'),
    endDate: new Date('2026-10-06T00:00:00.000Z'),
    allocatedBy: userByEmail('central@pranshu.com'),
    isActive: true,
    metadata: { notes: '', restrictions: [], autoRenew: false }
  });

  console.log('ðŸ“Š Budgets: 3');
  console.log('\nðŸ” All passwords: password123');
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
  console.log('   Sharma Suppliers:          vendor2@pranshu.com (username: pranshus-ven0001)');
  console.log('   Gupta Office Solutions:    rajesh@guptaoffice.in (username: pranshus-ven0002)');
  console.log('   Capital Facilities Svc:    manish@capitalfacilities.co.in (username: nexus-ven0001)\n');

  await mongoose.disconnect();
};

run().catch(e => { console.error('âŒ', e); process.exit(1); });

