require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const seedDeliveryProofTestData = async () => {
  try {
    console.log('Starting delivery proof test data seeding...');

    // Get existing data
    const adminUser = await User.findOne({ role: 'super_admin' });
    const customerAdmin = await User.findOne({ role: 'customer_admin' });
    const customer = await Customer.findOne({ _id: customerAdmin.customerId });
    const products = await Product.find().limit(3);

    if (!adminUser || !customerAdmin || !customer || products.length === 0) {
      console.error('Required data not found. Please run seedData.js first.');
      process.exit(1);
    }

    console.log('Found existing data...');

    // Create orders with different statuses
    const orders = [];

    // Order 1: Shipped status (ready for delivery proof)
    const order1 = await Order.create({
      customerId: customer._id,
      placedBy: customerAdmin._id,
      items: [
        {
          productId: products[0]._id,
          sku: products[0].sku || 'SKU001',
          name: products[0].name,
          quantity: 5,
          unitPrice: products[0].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[0].pricing.basePrice * 5,
          gstRate: products[0].pricing.gstRate,
          gstAmount: (products[0].pricing.basePrice * 5 * products[0].pricing.gstRate) / 100,
          totalAmount: (products[0].pricing.basePrice * 5) * (1 + products[0].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[0].pricing.basePrice * 5,
        totalDiscount: 0,
        taxableAmount: products[0].pricing.basePrice * 5,
        gstTotal: (products[0].pricing.basePrice * 5 * products[0].pricing.gstRate) / 100,
        grandTotal: (products[0].pricing.basePrice * 5) * (1 + products[0].pricing.gstRate / 100)
      },
      status: 'shipped',
      approvalStatus: 'approved',
      requiresApproval: false,
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Submitted for approval' },
        { status: 'approved', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order processing started' },
        { status: 'shipped', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order shipped' }
      ]
    });
    orders.push(order1);

    // Order 2: Another shipped order
    const order2 = await Order.create({
      customerId: customer._id,
      placedBy: customerAdmin._id,
      items: [
        {
          productId: products[1]._id,
          sku: products[1].sku || 'SKU002',
          name: products[1].name,
          quantity: 10,
          unitPrice: products[1].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[1].pricing.basePrice * 10,
          gstRate: products[1].pricing.gstRate,
          gstAmount: (products[1].pricing.basePrice * 10 * products[1].pricing.gstRate) / 100,
          totalAmount: (products[1].pricing.basePrice * 10) * (1 + products[1].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[1].pricing.basePrice * 10,
        totalDiscount: 0,
        taxableAmount: products[1].pricing.basePrice * 10,
        gstTotal: (products[1].pricing.basePrice * 10 * products[1].pricing.gstRate) / 100,
        grandTotal: (products[1].pricing.basePrice * 10) * (1 + products[1].pricing.gstRate / 100)
      },
      status: 'shipped',
      approvalStatus: 'approved',
      requiresApproval: false,
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Order created' },
        { status: 'approved', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order processing' },
        { status: 'shipped', timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order shipped' }
      ]
    });
    orders.push(order2);

    // Order 3: Processing status (cannot upload delivery proof yet)
    const order3 = await Order.create({
      customerId: customer._id,
      placedBy: customerAdmin._id,
      items: [
        {
          productId: products[2]._id,
          sku: products[2].sku || 'SKU003',
          name: products[2].name,
          quantity: 2,
          unitPrice: products[2].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[2].pricing.basePrice * 2,
          gstRate: products[2].pricing.gstRate,
          gstAmount: (products[2].pricing.basePrice * 2 * products[2].pricing.gstRate) / 100,
          totalAmount: (products[2].pricing.basePrice * 2) * (1 + products[2].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[2].pricing.basePrice * 2,
        totalDiscount: 0,
        taxableAmount: products[2].pricing.basePrice * 2,
        gstTotal: (products[2].pricing.basePrice * 2 * products[2].pricing.gstRate) / 100,
        grandTotal: (products[2].pricing.basePrice * 2) * (1 + products[2].pricing.gstRate / 100)
      },
      status: 'processing',
      approvalStatus: 'approved',
      requiresApproval: false,
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Order created' },
        { status: 'approved', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order processing' }
      ]
    });
    orders.push(order3);

    console.log('\n✅ Delivery proof test data seeded successfully!');
    console.log('\n📦 Created Orders:');
    console.log(`1. Order ${order1.orderNumber} - Status: SHIPPED (Ready for delivery proof)`);
    console.log(`2. Order ${order2.orderNumber} - Status: SHIPPED (Ready for delivery proof)`);
    console.log(`3. Order ${order3.orderNumber} - Status: PROCESSING (Not ready yet)`);
    console.log('\n👤 Test User:');
    console.log(`Email: ${customerAdmin.email}`);
    console.log(`Role: customer_admin`);
    console.log(`Password: Customer123!`);
    console.log('\n🧪 Testing Steps:');
    console.log('1. Login to web app with customer admin credentials');
    console.log('2. Navigate to Orders page');
    console.log('3. Open a SHIPPED order');
    console.log('4. Upload delivery proof photo');
    console.log('5. Mark order as delivered');
    console.log('6. Login to dashboard to view delivery proof');

  } catch (error) {
    console.error('Error seeding delivery proof test data:', error);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  seedDeliveryProofTestData();
});
