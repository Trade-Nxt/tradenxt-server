require('dotenv').config();
const mongoose = require('mongoose');
const Category = require('../src/models/Category');

const categories = [
  // Office Stationery & Supplies - Writing Instruments
  { categoryId: 'OS-0001', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Pens', hsnCode: '96081010' },
  { categoryId: 'OS-0002', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Pencils', hsnCode: '96091010' },
  { categoryId: 'OS-0003', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Markers', hsnCode: '96081020' },
  { categoryId: 'OS-0004', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Writing Instruments', level3ProductType: 'Highlighters', hsnCode: '96081030' },
  
  // Office Stationery & Supplies - Paper Products
  { categoryId: 'OS-0011', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Paper Products', level3ProductType: 'A4 Paper', hsnCode: '48025610' },
  { categoryId: 'OS-0012', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Paper Products', level3ProductType: 'Notebooks', hsnCode: '48201030' },
  { categoryId: 'OS-0013', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Paper Products', level3ProductType: 'Sticky Notes', hsnCode: '48201090' },
  
  // Office Stationery & Supplies - Desk Accessories
  { categoryId: 'OS-0021', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Desk Accessories', level3ProductType: 'Staplers', hsnCode: '82055100' },
  { categoryId: 'OS-0022', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Desk Accessories', level3ProductType: 'Paper Clips', hsnCode: '83051000' },
  { categoryId: 'OS-0023', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Desk Accessories', level3ProductType: 'Scissors', hsnCode: '82130000' },
  { categoryId: 'OS-0024', level1MainCategory: 'Office Stationery & Supplies', level2SubCategory: 'Desk Accessories', level3ProductType: 'Tape Dispensers', hsnCode: '39269099' },
  
  // Cleaning & Housekeeping - Cleaning Chemicals
  { categoryId: 'CH-0001', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Floor Cleaners', hsnCode: '34029090' },
  { categoryId: 'CH-0002', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Glass Cleaners', hsnCode: '34029020' },
  { categoryId: 'CH-0003', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Toilet Cleaners', hsnCode: '34029030' },
  { categoryId: 'CH-0004', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Disinfectants', hsnCode: '38089390' },
  
  // Cleaning & Housekeeping - Cleaning Tools
  { categoryId: 'CH-0011', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Tools', level3ProductType: 'Mops', hsnCode: '96034000' },
  { categoryId: 'CH-0012', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Tools', level3ProductType: 'Brooms', hsnCode: '96031000' },
  { categoryId: 'CH-0013', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Tools', level3ProductType: 'Dusters', hsnCode: '96039000' },
  { categoryId: 'CH-0014', level1MainCategory: 'Cleaning & Housekeeping', level2SubCategory: 'Cleaning Tools', level3ProductType: 'Scrubbers', hsnCode: '96032100' },
  
  // Pantry & Refreshments - Beverages
  { categoryId: 'PR-0001', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Beverages', level3ProductType: 'Tea', hsnCode: '09021000' },
  { categoryId: 'PR-0002', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Beverages', level3ProductType: 'Coffee', hsnCode: '09012100' },
  { categoryId: 'PR-0003', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Beverages', level3ProductType: 'Milk Powder', hsnCode: '04021010' },
  { categoryId: 'PR-0004', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Beverages', level3ProductType: 'Sugar', hsnCode: '17019990' },
  
  // Pantry & Refreshments - Snacks
  { categoryId: 'PR-0011', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Snacks', level3ProductType: 'Biscuits', hsnCode: '19053100' },
  { categoryId: 'PR-0012', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Snacks', level3ProductType: 'Namkeen', hsnCode: '19059030' },
  { categoryId: 'PR-0013', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Snacks', level3ProductType: 'Chips', hsnCode: '20052000' },
  
  // Pantry & Refreshments - Disposables
  { categoryId: 'PR-0021', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Disposables', level3ProductType: 'Paper Cups', hsnCode: '48236910' },
  { categoryId: 'PR-0022', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Disposables', level3ProductType: 'Plastic Cups', hsnCode: '39241090' },
  { categoryId: 'PR-0023', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Disposables', level3ProductType: 'Plates', hsnCode: '39241010' },
  { categoryId: 'PR-0024', level1MainCategory: 'Pantry & Refreshments', level2SubCategory: 'Disposables', level3ProductType: 'Tissues', hsnCode: '48181010' },
  
  // Safety & Security - Personal Protective Equipment
  { categoryId: 'SS-0001', level1MainCategory: 'Safety & Security', level2SubCategory: 'Personal Protective Equipment', level3ProductType: 'Safety Gloves', hsnCode: '39262000' },
  { categoryId: 'SS-0002', level1MainCategory: 'Safety & Security', level2SubCategory: 'Personal Protective Equipment', level3ProductType: 'Safety Helmets', hsnCode: '39261000' },
  { categoryId: 'SS-0003', level1MainCategory: 'Safety & Security', level2SubCategory: 'Personal Protective Equipment', level3ProductType: 'Safety Shoes', hsnCode: '64031200' },
  { categoryId: 'SS-0004', level1MainCategory: 'Safety & Security', level2SubCategory: 'Personal Protective Equipment', level3ProductType: 'Face Masks', hsnCode: '63079090' },
  
  // Safety & Security - Fire Safety
  { categoryId: 'SS-0011', level1MainCategory: 'Safety & Security', level2SubCategory: 'Fire Safety', level3ProductType: 'Fire Extinguishers', hsnCode: '84241000' },
  { categoryId: 'SS-0012', level1MainCategory: 'Safety & Security', level2SubCategory: 'Fire Safety', level3ProductType: 'Smoke Detectors', hsnCode: '85318090' },
  { categoryId: 'SS-0013', level1MainCategory: 'Safety & Security', level2SubCategory: 'Fire Safety', level3ProductType: 'Fire Alarms', hsnCode: '85318010' },
  
  // IT & Electronics - Computer Accessories
  { categoryId: 'IT-0001', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Accessories', level3ProductType: 'Mouse', hsnCode: '84716060' },
  { categoryId: 'IT-0002', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Accessories', level3ProductType: 'Keyboard', hsnCode: '84716020' },
  { categoryId: 'IT-0003', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Accessories', level3ProductType: 'USB Drives', hsnCode: '85235200' },
  { categoryId: 'IT-0004', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Computer Accessories', level3ProductType: 'HDMI Cables', hsnCode: '85444900' },
  
  // IT & Electronics - Networking
  { categoryId: 'IT-0011', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Networking', level3ProductType: 'LAN Cables', hsnCode: '85444200' },
  { categoryId: 'IT-0012', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Networking', level3ProductType: 'Routers', hsnCode: '85176290' },
  { categoryId: 'IT-0013', level1MainCategory: 'IT & Electronics', level2SubCategory: 'Networking', level3ProductType: 'Switches', hsnCode: '85176990' },
  
  // Furniture & Fixtures - Office Furniture
  { categoryId: 'FU-0001', level1MainCategory: 'Furniture & Fixtures', level2SubCategory: 'Office Furniture', level3ProductType: 'Office Chairs', hsnCode: '94013010' },
  { categoryId: 'FU-0002', level1MainCategory: 'Furniture & Fixtures', level2SubCategory: 'Office Furniture', level3ProductType: 'Office Tables', hsnCode: '94033010' },
  { categoryId: 'FU-0003', level1MainCategory: 'Furniture & Fixtures', level2SubCategory: 'Office Furniture', level3ProductType: 'Filing Cabinets', hsnCode: '94030030' },
  
  // Electrical & Lighting - Lighting
  { categoryId: 'EL-0001', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Lighting', level3ProductType: 'LED Bulbs', hsnCode: '85395000' },
  { categoryId: 'EL-0002', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Lighting', level3ProductType: 'Tube Lights', hsnCode: '85392190' },
  { categoryId: 'EL-0003', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Lighting', level3ProductType: 'Emergency Lights', hsnCode: '85131020' },
  
  // Electrical & Lighting - Electrical Accessories
  { categoryId: 'EL-0011', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Electrical Accessories', level3ProductType: 'Extension Cords', hsnCode: '85444290' },
  { categoryId: 'EL-0012', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Electrical Accessories', level3ProductType: 'Power Strips', hsnCode: '85366990' },
  { categoryId: 'EL-0013', level1MainCategory: 'Electrical & Lighting', level2SubCategory: 'Electrical Accessories', level3ProductType: 'Switches', hsnCode: '85365090' }
];

const seedCategories = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB Connected for seeding...');

    await Category.deleteMany({});
    console.log('Existing categories cleared');

    await Category.insertMany(categories);
    console.log(`✓ ${categories.length} categories seeded successfully`);

    mongoose.connection.close();
  } catch (error) {
    console.error('❌ Seeding error:', error);
    process.exit(1);
  }
};

seedCategories();
