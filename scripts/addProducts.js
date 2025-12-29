require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev';

const products = [
  {"categoryId":"OS-0001","mainCategory":"Office Stationery","subCategory":"Writing Instruments","productType":"Pens","variant":"Ball Point Pen","uom":"Piece","typicalPackage":"Box of 10","targetSegment":"All","hsnCode":"96081010","isActive":true},
  {"categoryId":"OS-0002","mainCategory":"Office Stationery","subCategory":"Writing Instruments","productType":"Pens","variant":"Gel Pen","uom":"Piece","typicalPackage":"Box of 10","targetSegment":"All","hsnCode":"96081010","isActive":true},
  {"categoryId":"OS-0003","mainCategory":"Office Stationery","subCategory":"Writing Instruments","productType":"Pens","variant":"Fountain Pen","uom":"Piece","typicalPackage":"Box of 10","targetSegment":"Corporate/School","hsnCode":"96081010","isActive":true},
  {"categoryId":"OS-0004","mainCategory":"Office Stationery","subCategory":"Writing Instruments","productType":"Markers","variant":"Whiteboard Marker","uom":"Piece","typicalPackage":"Box of 10","targetSegment":"Corporate/Education","hsnCode":"96081020","isActive":true},
  {"categoryId":"OS-0005","mainCategory":"Office Stationery","subCategory":"Writing Instruments","productType":"Markers","variant":"Permanent Marker","uom":"Piece","typicalPackage":"Box of 10","targetSegment":"Corporate/Industrial","hsnCode":"96081020","isActive":true},
  {"categoryId":"HK-0001","mainCategory":"Housekeeping & Cleaning","subCategory":"Cleaning Chemicals","productType":"Floor Cleaners","variant":"Tile Floor Cleaner 5L","uom":"Litre","typicalPackage":"Can","targetSegment":"Corporate/Hospitality","hsnCode":"34029090","isActive":true},
  {"categoryId":"HK-0002","mainCategory":"Housekeeping & Cleaning","subCategory":"Cleaning Chemicals","productType":"Floor Cleaners","variant":"Phenyl White 5L","uom":"Litre","typicalPackage":"Can","targetSegment":"All","hsnCode":"34029090","isActive":true},
  {"categoryId":"PN-0001","mainCategory":"Pantry Supplies","subCategory":"Hot Beverages","productType":"Tea","variant":"Tea Bags Box","uom":"Box","typicalPackage":"Box of 100","targetSegment":"Corporate","hsnCode":"09024000","isActive":true},
  {"categoryId":"PN-0002","mainCategory":"Pantry Supplies","subCategory":"Hot Beverages","productType":"Tea","variant":"Loose Tea 1kg","uom":"KG","typicalPackage":"Packet","targetSegment":"Corporate","hsnCode":"09024000","isActive":true},
  {"categoryId":"EL-0001","mainCategory":"Electronics & IT","subCategory":"Computing","productType":"Input Devices","variant":"Wireless Mouse","uom":"Piece","typicalPackage":"Individual","targetSegment":"Corporate","hsnCode":"84716060","isActive":true},
  {"categoryId":"EL-0002","mainCategory":"Electronics & IT","subCategory":"Computing","productType":"Input Devices","variant":"Wireless Keyboard","uom":"Piece","typicalPackage":"Individual","targetSegment":"Corporate","hsnCode":"84716020","isActive":true},
  {"categoryId":"PK-0001","mainCategory":"Packaging & Shipping","subCategory":"Boxes","productType":"Corrugated","variant":"Corrugated Box Medium","uom":"Piece","typicalPackage":"Pack of 25","targetSegment":"Commercial","hsnCode":"48191000","isActive":true},
  {"categoryId":"OF-0001","mainCategory":"Office Furniture","subCategory":"Seating","productType":"Chairs","variant":"Executive Chair","uom":"Piece","typicalPackage":"Individual","targetSegment":"Corporate","hsnCode":"94013000","isActive":true},
  {"categoryId":"SF-0001","mainCategory":"Safety & First Aid","subCategory":"First Aid","productType":"Kits","variant":"Basic First Aid Kit","uom":"Kit","typicalPackage":"Individual","targetSegment":"All","hsnCode":"30061000","isActive":true},
  {"categoryId":"ID-0001","mainCategory":"Identification","subCategory":"ID Cards","productType":"Employee","variant":"Employee ID Card","uom":"Piece","typicalPackage":"Pack of 100","targetSegment":"Corporate","hsnCode":"39209990","isActive":true}
];

const convertToProductModel = (item) => {
  // Find or create category
  return {
    name: `${item.productType} - ${item.variant}`,
    description: `${item.mainCategory} > ${item.subCategory} > ${item.productType} - ${item.variant}`,
    shortDescription: `${item.variant} for ${item.targetSegment}`,
    brand: 'Generic',
    specifications: [
      { name: 'Category', value: item.mainCategory, unit: '' },
      { name: 'Type', value: item.productType, unit: '' },
      { name: 'Package', value: item.typicalPackage, unit: '' }
    ],
    pricing: {
      basePrice: 100,
      mrp: 120,
      gstRate: 18,
      hsnCode: item.hsnCode
    },
    inventory: {
      unit: item.uom.toLowerCase() === 'kg' ? 'kg' : 
            item.uom.toLowerCase() === 'litre' ? 'liter' : 
            item.uom.toLowerCase() === 'ml' ? 'liter' : 
            item.uom.toLowerCase() === 'gram' ? 'kg' : 
            item.uom.toLowerCase() === 'box' ? 'box' : 
            item.uom.toLowerCase() === 'set' ? 'set' : 
            item.uom.toLowerCase() === 'kit' ? 'piece' : 'piece',
      minOrderQty: 1,
      stockStatus: 'in_stock'
    },
    tags: [item.mainCategory.toLowerCase(), item.productType.toLowerCase()],
    isActive: item.isActive,
    categoryData: {
      categoryId: item.categoryId,
      level1MainCategory: item.mainCategory,
      level2SubCategory: item.subCategory,
      level3ProductType: item.productType,
      hsnCode: item.hsnCode
    }
  };
};

async function run() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    let successCount = 0;
    
    for (const item of products) {
      try {
        // Find or create category
        let category = await Category.findOne({ categoryId: item.categoryId });
        
        if (!category) {
          category = await Category.create({
            categoryId: item.categoryId,
            level1MainCategory: item.mainCategory,
            level2SubCategory: item.subCategory,
            level3ProductType: item.productType,
            hsnCode: item.hsnCode,
            isActive: true
          });
          console.log(`✓ Created category: ${item.categoryId}`);
        }
        
        // Convert and create product
        const productData = convertToProductModel(item);
        productData.categoryId = category._id;
        
        const product = await Product.create(productData);
        console.log(`✓ Added: ${product.name} (SKU: ${product.sku})`);
        successCount++;
        
      } catch (error) {
        console.error(`✗ Failed: ${item.variant} - ${error.message}`);
      }
    }
    
    console.log(`\n🎉 Successfully added ${successCount}/${products.length} products!`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('✅ Done!');
  }
}

run();