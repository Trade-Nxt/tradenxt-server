require('dotenv').config();
const mongoose = require('mongoose');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
  console.log('✅ MongoDB connected');

  // Create Housekeeping categories
  const categories = await Category.insertMany([
    { categoryId: 'HK-0001', level1MainCategory: 'Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Floor Cleaners', hsnCode: '34022090' },
    { categoryId: 'HK-0002', level1MainCategory: 'Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Glass Cleaners', hsnCode: '34022090' },
    { categoryId: 'HK-0003', level1MainCategory: 'Housekeeping', level2SubCategory: 'Cleaning Chemicals', level3ProductType: 'Toilet Cleaners', hsnCode: '34022090' },
    { categoryId: 'HK-0004', level1MainCategory: 'Housekeeping', level2SubCategory: 'Cleaning Tools', level3ProductType: 'Mops & Brooms', hsnCode: '96031000' },
    { categoryId: 'HK-0005', level1MainCategory: 'Housekeeping', level2SubCategory: 'Disposables', level3ProductType: 'Garbage Bags', hsnCode: '39232990' },
  ]);
  console.log(`✅ Created ${categories.length} housekeeping categories`);

  // 20 housekeeping products
  const products = [
    { name: 'Floor Cleaner Lavender 5L', cat: 0, price: 320, brand: 'Domex', unit: 'bottle' },
    { name: 'Floor Cleaner Citrus 5L', cat: 0, price: 310, brand: 'Lizol', unit: 'bottle' },
    { name: 'Floor Cleaner Pine 5L', cat: 0, price: 340, brand: 'Lizol', unit: 'bottle' },
    { name: 'Floor Cleaner Jasmine 1L', cat: 0, price: 85, brand: 'Domex', unit: 'bottle' },
    { name: 'Glass Cleaner Spray 500ml', cat: 1, price: 150, brand: 'Colin', unit: 'bottle' },
    { name: 'Glass Cleaner Refill 1L', cat: 1, price: 180, brand: 'Colin', unit: 'bottle' },
    { name: 'Glass Cleaner Wipes (Pack of 50)', cat: 1, price: 220, brand: 'Scotch-Brite', unit: 'pack' },
    { name: 'Toilet Cleaner Liquid 1L', cat: 2, price: 120, brand: 'Harpic', unit: 'bottle' },
    { name: 'Toilet Cleaner Gel 500ml', cat: 2, price: 95, brand: 'Harpic', unit: 'bottle' },
    { name: 'Toilet Rim Block (Pack of 3)', cat: 2, price: 180, brand: 'Domex', unit: 'pack' },
    { name: 'Kentucky Mop Refill', cat: 3, price: 250, brand: 'Gala', unit: 'piece' },
    { name: 'Flat Mop with Bucket', cat: 3, price: 850, brand: 'Spotzero', unit: 'set' },
    { name: 'Heavy Duty Broom', cat: 3, price: 180, brand: 'Gala', unit: 'piece' },
    { name: 'Microfiber Duster', cat: 3, price: 220, brand: 'Scotch-Brite', unit: 'piece' },
    { name: 'Scrub Pad Green (Pack of 10)', cat: 3, price: 120, brand: 'Scotch-Brite', unit: 'pack' },
    { name: 'Garbage Bags 19x21 (Pack of 30)', cat: 4, price: 90, brand: 'Ezee', unit: 'pack' },
    { name: 'Garbage Bags 24x32 (Pack of 15)', cat: 4, price: 110, brand: 'Ezee', unit: 'pack' },
    { name: 'Biodegradable Garbage Bags Large (Pack of 20)', cat: 4, price: 160, brand: 'Beco', unit: 'pack' },
    { name: 'Wet Floor Caution Sign', cat: 3, price: 450, brand: 'Generic', unit: 'piece' },
    { name: 'Hand Sanitizer 500ml Pump', cat: 1, price: 199, brand: 'Dettol', unit: 'bottle' },
  ];

  for (const p of products) {
    await Product.create({
      name: p.name,
      description: `${p.name} - Professional grade housekeeping supply for commercial and office use.`,
      shortDescription: `Premium ${categories[p.cat].level3ProductType}`,
      categoryId: categories[p.cat]._id,
      brand: p.brand,
      pricing: {
        basePrice: p.price,
        mrp: Math.ceil(p.price * 1.2),
        gstRate: 18,
        hsnCode: categories[p.cat].hsnCode
      },
      inventory: {
        unit: p.unit,
        minOrderQty: 1,
        maxOrderQty: 500,
        stockStatus: 'in_stock'
      },
      tags: ['Housekeeping', categories[p.cat].level2SubCategory],
      isActive: true
    });
  }

  console.log(`✅ Created 20 housekeeping products`);
  await mongoose.disconnect();
  process.exit(0);
};

run().catch(err => { console.error('❌', err); process.exit(1); });
