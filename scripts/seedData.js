require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const PriceList = require('../src/models/PriceList');
const Catalog = require('../src/models/Catalog');
const Order = require('../src/models/Order');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected for seeding...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const seedData = async () => {
  try {
    // Clear existing data
    await Promise.all([
      User.deleteMany({}),
      Customer.deleteMany({}),
      Category.deleteMany({}),
      Product.deleteMany({}),
      PriceList.deleteMany({}),
      Catalog.deleteMany({}),
      Order.deleteMany({})
    ]);

    console.log('Cleared existing data...');

    // 1. Create Admin Users
    const adminUser = await User.create({
      email: 'admin@tradenxt.com',
      password: 'Admin123!',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin'
    });

    const opsAdmin = await User.create({
      email: 'ops@tradenxt.com',
      password: 'Ops123!',
      firstName: 'Operations',
      lastName: 'Admin',
      role: 'ops_admin'
    });

    console.log('Created admin users...');

    // 2. Create Categories
    const categories = [];
    
    // Create parent categories first
    const electronics = await Category.create({ name: 'Electronics', description: 'Electronic components and devices' });
    const industrial = await Category.create({ name: 'Industrial Equipment', description: 'Heavy machinery and industrial tools' });
    const office = await Category.create({ name: 'Office Supplies', description: 'Stationery and office equipment' });
    const safety = await Category.create({ name: 'Safety Equipment', description: 'Safety gear and protective equipment' });
    
    categories.push(electronics, industrial, office, safety);

    // Create subcategories
    const subCategories = [];
    const cables = await Category.create({ name: 'Cables & Wires', parentId: electronics._id, description: 'Various cables and wiring' });
    const sensors = await Category.create({ name: 'Sensors', parentId: electronics._id, description: 'Electronic sensors' });
    const motors = await Category.create({ name: 'Motors', parentId: industrial._id, description: 'Industrial motors' });
    const pumps = await Category.create({ name: 'Pumps', parentId: industrial._id, description: 'Industrial pumps' });
    
    subCategories.push(cables, sensors, motors, pumps);

    console.log('Created categories...');

    // 3. Create Products
    const products = await Product.create([
      {
        name: 'HDMI Cable 2m',
        description: 'High-speed HDMI cable for audio/video transmission',
        categoryId: subCategories[0]._id,
        brand: 'TechCorp',
        specifications: [
          { name: 'Length', value: '2', unit: 'meters' },
          { name: 'Version', value: '2.1', unit: '' }
        ],
        pricing: { basePrice: 250, mrp: 300, gstRate: 18, hsnCode: '8544' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'in_stock' },
        tags: ['hdmi', 'cable', 'electronics']
      },
      {
        name: 'Temperature Sensor DS18B20',
        description: 'Digital temperature sensor with high accuracy',
        categoryId: subCategories[1]._id,
        brand: 'SensorTech',
        specifications: [
          { name: 'Range', value: '-55 to +125', unit: '°C' },
          { name: 'Accuracy', value: '±0.5', unit: '°C' }
        ],
        pricing: { basePrice: 150, mrp: 200, gstRate: 18, hsnCode: '9025' },
        inventory: { unit: 'piece', minOrderQty: 5, stockStatus: 'in_stock' },
        tags: ['sensor', 'temperature', 'digital']
      },
      {
        name: '1HP Industrial Motor',
        description: '3-phase industrial motor for heavy-duty applications',
        categoryId: subCategories[2]._id,
        brand: 'MotorMax',
        specifications: [
          { name: 'Power', value: '1', unit: 'HP' },
          { name: 'RPM', value: '1440', unit: 'rpm' }
        ],
        pricing: { basePrice: 8500, mrp: 10000, gstRate: 18, hsnCode: '8501' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'in_stock' },
        tags: ['motor', 'industrial', '1hp']
      },
      {
        name: 'Centrifugal Pump 2HP',
        description: 'High-efficiency centrifugal pump for industrial use',
        categoryId: subCategories[3]._id,
        brand: 'PumpPro',
        specifications: [
          { name: 'Power', value: '2', unit: 'HP' },
          { name: 'Flow Rate', value: '100', unit: 'LPM' }
        ],
        pricing: { basePrice: 15000, mrp: 18000, gstRate: 18, hsnCode: '8413' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'low_stock' },
        tags: ['pump', 'centrifugal', '2hp']
      },
      {
        name: 'A4 Copy Paper',
        description: 'Premium quality A4 size copy paper',
        categoryId: categories[2]._id,
        brand: 'PaperPlus',
        specifications: [
          { name: 'Size', value: 'A4', unit: '' },
          { name: 'GSM', value: '70', unit: 'gsm' }
        ],
        pricing: { basePrice: 300, mrp: 350, gstRate: 12, hsnCode: '4802' },
        inventory: { unit: 'box', minOrderQty: 10, stockStatus: 'in_stock' },
        tags: ['paper', 'a4', 'office']
      }
    ]);

    console.log('Created products...');

    // 4. Create Customers
    const customers = await Customer.create([
      {
        companyName: 'ABC Manufacturing Ltd',
        gstNumber: '29ABCDE1234F1Z5',
        panNumber: 'ABCDE1234F',
        contactDetails: {
          primaryContact: 'Rajesh Kumar',
          email: 'rajesh@abcmfg.com',
          phone: '9876543210'
        },
        addresses: {
          billing: {
            street: '123 Industrial Area',
            city: 'Mumbai',
            state: 'Maharashtra',
            pincode: '400001'
          }
        },
        locations: [{
          name: 'Main Plant',
          type: 'plant',
          address: {
            street: '123 Industrial Area',
            city: 'Mumbai',
            state: 'Maharashtra',
            pincode: '400001'
          },
          monthlyBudget: 500000
        }],
        settings: {
          accessModes: ['web', 'mobile'],
          approvalRequired: true,
          autoApprovalLimit: 50000,
          maxOrderValue: 1000000
        }
      },
      {
        companyName: 'XYZ Electronics Pvt Ltd',
        gstNumber: '27XYZAB5678G2H3',
        panNumber: 'XYZAB5678G',
        contactDetails: {
          primaryContact: 'Priya Sharma',
          email: 'priya@xyzelec.com',
          phone: '9876543211'
        },
        addresses: {
          billing: {
            street: '456 Tech Park',
            city: 'Bangalore',
            state: 'Karnataka',
            pincode: '560001'
          }
        },
        locations: [{
          name: 'R&D Center',
          type: 'office',
          address: {
            street: '456 Tech Park',
            city: 'Bangalore',
            state: 'Karnataka',
            pincode: '560001'
          },
          monthlyBudget: 300000
        }],
        settings: {
          accessModes: ['web'],
          approvalRequired: true,
          autoApprovalLimit: 25000,
          maxOrderValue: 500000
        }
      }
    ]);

    console.log('Created customers...');

    // 5. Create Customer Users
    const customerUsers = await User.create([
      {
        email: 'rajesh@abcmfg.com',
        password: 'Customer123!',
        firstName: 'Rajesh',
        lastName: 'Kumar',
        role: 'customer_admin',
        customerId: customers[0]._id,
        locationAccess: [{ locationId: customers[0].locations[0]._id, permissions: ['view', 'order', 'approve'] }],
        approvalLimits: { maxOrderValue: 100000, requiresSecondaryApproval: false }
      },
      {
        email: 'purchaser@abcmfg.com',
        password: 'Purchaser123!',
        firstName: 'Suresh',
        lastName: 'Gupta',
        role: 'purchaser',
        customerId: customers[0]._id,
        locationAccess: [{ locationId: customers[0].locations[0]._id, permissions: ['view', 'order'] }]
      },
      {
        email: 'priya@xyzelec.com',
        password: 'Customer123!',
        firstName: 'Priya',
        lastName: 'Sharma',
        role: 'customer_admin',
        customerId: customers[1]._id,
        locationAccess: [{ locationId: customers[1].locations[0]._id, permissions: ['view', 'order', 'approve'] }],
        approvalLimits: { maxOrderValue: 75000, requiresSecondaryApproval: false }
      }
    ]);

    console.log('Created customer users...');

    // 6. Create Price Lists
    const priceLists = await PriceList.create([
      {
        name: 'ABC Manufacturing Price List',
        customerId: customers[0]._id,
        type: 'customer_specific',
        priority: 1,
        prices: [
          { productId: products[0]._id, customPrice: 220, minQty: 1 },
          { productId: products[1]._id, customPrice: 130, minQty: 5 },
          { productId: products[2]._id, customPrice: 8000, minQty: 1 }
        ],
        volumeSlabs: [
          { minValue: 50000, maxValue: 100000, discountPercent: 2 },
          { minValue: 100000, discountPercent: 5 }
        ],
        createdBy: adminUser._id
      },
      {
        name: 'XYZ Electronics Price List',
        customerId: customers[1]._id,
        type: 'customer_specific',
        priority: 1,
        prices: [
          { productId: products[0]._id, customPrice: 230, minQty: 1 },
          { productId: products[1]._id, customPrice: 140, minQty: 3 }
        ],
        categoryPricing: [
          { categoryId: categories[0]._id, discountPercent: 8, minQty: 1 }
        ],
        createdBy: adminUser._id
      }
    ]);

    console.log('Created price lists...');

    // 7. Create Catalogs
    const catalogs = await Catalog.create([
      {
        name: 'ABC Manufacturing Catalog',
        customerId: customers[0]._id,
        type: 'custom',
        products: [
          { productId: products[0]._id, isVisible: true, displayOrder: 1 },
          { productId: products[1]._id, isVisible: true, displayOrder: 2 },
          { productId: products[2]._id, isVisible: true, displayOrder: 3 },
          { productId: products[3]._id, isVisible: true, displayOrder: 4 }
        ],
        categories: [
          { categoryId: categories[0]._id, isEnabled: true, displayOrder: 1 },
          { categoryId: categories[1]._id, isEnabled: true, displayOrder: 2 }
        ],
        settings: { showPrices: true, allowOrdering: true, showStock: true },
        createdBy: adminUser._id
      },
      {
        name: 'XYZ Electronics Catalog',
        customerId: customers[1]._id,
        type: 'custom',
        products: [
          { productId: products[0]._id, isVisible: true, displayOrder: 1 },
          { productId: products[1]._id, isVisible: true, displayOrder: 2 },
          { productId: products[4]._id, isVisible: true, displayOrder: 3 }
        ],
        categories: [
          { categoryId: categories[0]._id, isEnabled: true, displayOrder: 1 },
          { categoryId: categories[2]._id, isEnabled: true, displayOrder: 2 }
        ],
        settings: { showPrices: true, allowOrdering: true, showStock: true },
        createdBy: adminUser._id
      }
    ]);

    // Update customers with catalog references
    await Customer.findByIdAndUpdate(customers[0]._id, { catalogId: catalogs[0]._id, priceListIds: [priceLists[0]._id] });
    await Customer.findByIdAndUpdate(customers[1]._id, { catalogId: catalogs[1]._id, priceListIds: [priceLists[1]._id] });

    console.log('Created catalogs...');

    console.log('\n🎉 Demo data seeded successfully!');
    console.log('\nLogin Credentials:');
    console.log('Admin: admin@tradenxt.com / Admin123!');
    console.log('Ops Admin: ops@tradenxt.com / Ops123!');
    console.log('Customer 1: rajesh@abcmfg.com / Customer123!');
    console.log('Customer 2: priya@xyzelec.com / Customer123!');
    console.log('Purchaser: purchaser@abcmfg.com / Purchaser123!');

  } catch (error) {
    console.error('Error seeding data:', error);
  } finally {
    mongoose.connection.close();
  }
};

// Run the seeding
connectDB().then(() => {
  seedData();
});

module.exports = { seedData };