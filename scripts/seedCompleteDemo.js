require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('✅ MongoDB Connected...');
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
};

const seedAllData = async () => {
  try {
    console.log('🗑️  Clearing existing data...');
    await Promise.all([
      User.deleteMany({}),
      Customer.deleteMany({}),
      Category.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      CustomerProductCatalog.deleteMany({})
    ]);

    // 1. Create Admin Users
    console.log('👤 Creating admin users...');
    const adminUser = await User.create({
      email: 'admin@tradenxt.com',
      password: 'Admin123!',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      isActive: true
    });

    // Note: ops_admin role removed - only super_admin, central_admin, branch_admin are valid
    console.log('  Super Admin created: admin@tradenxt.com');

    // 2. Create Categories
    console.log('📁 Creating categories...');
    const electronics = await Category.create({
      categoryId: 'EL-0001',
      level1MainCategory: 'Electronics',
      level2SubCategory: 'Cables',
      level3ProductType: 'HDMI Cables',
      hsnCode: '85444290'
    });

    const sensors = await Category.create({
      categoryId: 'EL-0002',
      level1MainCategory: 'Electronics',
      level2SubCategory: 'Sensors',
      level3ProductType: 'Temperature Sensors',
      hsnCode: '90258000'
    });

    const motors = await Category.create({
      categoryId: 'IN-0001',
      level1MainCategory: 'Industrial',
      level2SubCategory: 'Motors',
      level3ProductType: 'AC Motors',
      hsnCode: '85015100'
    });

    const pumps = await Category.create({
      categoryId: 'IN-0002',
      level1MainCategory: 'Industrial',
      level2SubCategory: 'Pumps',
      level3ProductType: 'Centrifugal Pumps',
      hsnCode: '84137090'
    });

    const office = await Category.create({
      categoryId: 'OF-0001',
      level1MainCategory: 'Office',
      level2SubCategory: 'Stationery',
      level3ProductType: 'Paper',
      hsnCode: '48025590'
    });

    // 3. Create Products
    console.log('📦 Creating products...');
    const products = await Product.create([
      {
        sku: 'HDMI-2M-001',
        name: 'HDMI Cable 2m',
        description: 'High-speed HDMI 2.1 cable for 4K/8K video transmission',
        categoryId: electronics._id,
        brand: 'TechCorp',
        specifications: [
          { name: 'Length', value: '2', unit: 'meters' },
          { name: 'Version', value: '2.1', unit: '' },
          { name: 'Resolution', value: '8K', unit: '' }
        ],
        pricing: { basePrice: 250, mrp: 350, gstRate: 18, hsnCode: '8544' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'in_stock' },
        images: [{ url: 'https://via.placeholder.com/400x400?text=HDMI+Cable', isPrimary: true }],
        tags: ['hdmi', 'cable', 'electronics', '4k', '8k']
      },
      {
        sku: 'TEMP-DS18-001',
        name: 'Temperature Sensor DS18B20',
        description: 'Digital temperature sensor with high accuracy and waterproof probe',
        categoryId: sensors._id,
        brand: 'SensorTech',
        specifications: [
          { name: 'Range', value: '-55 to +125', unit: '°C' },
          { name: 'Accuracy', value: '±0.5', unit: '°C' },
          { name: 'Interface', value: 'One-Wire', unit: '' }
        ],
        pricing: { basePrice: 150, mrp: 200, gstRate: 18, hsnCode: '9025' },
        inventory: { unit: 'piece', minOrderQty: 5, stockStatus: 'in_stock' },
        images: [{ url: 'https://via.placeholder.com/400x400?text=Temperature+Sensor', isPrimary: true }],
        tags: ['sensor', 'temperature', 'digital', 'waterproof']
      },
      {
        sku: 'MOTOR-1HP-001',
        name: '1HP Industrial Motor',
        description: '3-phase industrial motor for heavy-duty applications',
        categoryId: motors._id,
        brand: 'MotorMax',
        specifications: [
          { name: 'Power', value: '1', unit: 'HP' },
          { name: 'RPM', value: '1440', unit: 'rpm' },
          { name: 'Phase', value: '3', unit: 'phase' },
          { name: 'Voltage', value: '415', unit: 'V' }
        ],
        pricing: { basePrice: 8500, mrp: 10000, gstRate: 18, hsnCode: '8501' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'in_stock' },
        images: [{ url: 'https://via.placeholder.com/400x400?text=1HP+Motor', isPrimary: true }],
        tags: ['motor', 'industrial', '1hp', '3phase']
      },
      {
        sku: 'PUMP-2HP-001',
        name: 'Centrifugal Pump 2HP',
        description: 'High-efficiency centrifugal pump for industrial water applications',
        categoryId: pumps._id,
        brand: 'PumpPro',
        specifications: [
          { name: 'Power', value: '2', unit: 'HP' },
          { name: 'Flow Rate', value: '100', unit: 'LPM' },
          { name: 'Head', value: '30', unit: 'meters' }
        ],
        pricing: { basePrice: 15000, mrp: 18000, gstRate: 18, hsnCode: '8413' },
        inventory: { unit: 'piece', minOrderQty: 1, stockStatus: 'in_stock' },
        images: [{ url: 'https://via.placeholder.com/400x400?text=2HP+Pump', isPrimary: true }],
        tags: ['pump', 'centrifugal', '2hp', 'industrial']
      },
      {
        sku: 'PAPER-A4-001',
        name: 'A4 Copy Paper (500 Sheets)',
        description: 'Premium quality A4 size copy paper, 70 GSM',
        categoryId: office._id,
        brand: 'PaperPlus',
        specifications: [
          { name: 'Size', value: 'A4', unit: '' },
          { name: 'GSM', value: '70', unit: 'gsm' },
          { name: 'Sheets', value: '500', unit: 'sheets' }
        ],
        pricing: { basePrice: 300, mrp: 350, gstRate: 12, hsnCode: '4802' },
        inventory: { unit: 'box', minOrderQty: 5, stockStatus: 'in_stock' },
        images: [{ url: 'https://via.placeholder.com/400x400?text=A4+Paper', isPrimary: true }],
        tags: ['paper', 'a4', 'office', 'stationery']
      }
    ]);

    // 4. Create Customer
    console.log('🏢 Creating customer...');
    const customer = await Customer.create({
      companyName: 'ABC Manufacturing Ltd',
      customerCode: 'CUST001',
      gstNumber: '29ABCDE1234F1Z5',
      panNumber: 'ABCDE1234F',
      contactDetails: {
        primaryContact: 'Rajesh Kumar',
        email: 'rajesh@abcmfg.com',
        phone: '9876543210',
        alternatePhone: '9876543211'
      },
      addresses: {
        billing: {
          street: '123 Industrial Area, Phase 1',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India'
        },
        shipping: {
          street: '123 Industrial Area, Phase 1',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India'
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
        contactPerson: 'Suresh Gupta',
        contactPhone: '9876543212',
        monthlyBudget: 500000
      }],
      settings: {
        accessModes: ['web', 'mobile'],
        approvalRequired: false,
        autoApprovalLimit: 100000,
        maxOrderValue: 1000000
      },
      isActive: true
    });

    // 5. Create Customer Users
    console.log('👥 Creating customer users...');
    const customerAdmin = await User.create({
      email: 'rajesh@abcmfg.com',
      password: 'Customer123!',
      firstName: 'Rajesh',
      lastName: 'Kumar',
      role: 'central_admin',  // Changed from customer_admin
      userType: 'central_admin',
      customerId: customer._id,
      canApproveOrders: true,
      canCreateBranches: true,
      locationAccess: [{ 
        locationId: customer.locations[0]._id, 
        permissions: ['view', 'order', 'approve'] 
      }],
      isActive: true
    });

    const purchaser = await User.create({
      email: 'purchaser@abcmfg.com',
      password: 'Purchaser123!',
      firstName: 'Suresh',
      lastName: 'Gupta',
      role: 'branch_admin',  // Changed from purchaser
      userType: 'branch_admin',
      customerId: customer._id,
      canApproveOrders: false,
      locationAccess: [{ 
        locationId: customer.locations[0]._id, 
        permissions: ['view', 'order'] 
      }],
      isActive: true
    });

    // 6. Create Customer Product Catalog
    console.log('📋 Creating customer catalog...');
    for (const product of products) {
      await CustomerProductCatalog.create({
        customerId: customer._id,
        productId: product._id,
        customPrice: product.pricing.basePrice * 0.9, // 10% discount
        isActive: true
      });
    }

    // 7. Create Orders with different statuses
    console.log('📝 Creating orders...');
    
    // Order 1: Shipped (ready for delivery proof)
    const order1 = await Order.create({
      customerId: customer._id,
      placedBy: customerAdmin._id,
      locationId: customer.locations[0]._id,
      items: [
        {
          productId: products[0]._id,
          sku: products[0].sku,
          name: products[0].name,
          quantity: 10,
          unitPrice: products[0].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[0].pricing.basePrice * 10,
          gstRate: products[0].pricing.gstRate,
          gstAmount: (products[0].pricing.basePrice * 10 * products[0].pricing.gstRate) / 100,
          totalAmount: (products[0].pricing.basePrice * 10) * (1 + products[0].pricing.gstRate / 100)
        },
        {
          productId: products[1]._id,
          sku: products[1].sku,
          name: products[1].name,
          quantity: 20,
          unitPrice: products[1].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[1].pricing.basePrice * 20,
          gstRate: products[1].pricing.gstRate,
          gstAmount: (products[1].pricing.basePrice * 20 * products[1].pricing.gstRate) / 100,
          totalAmount: (products[1].pricing.basePrice * 20) * (1 + products[1].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: (products[0].pricing.basePrice * 10) + (products[1].pricing.basePrice * 20),
        totalDiscount: 0,
        taxableAmount: (products[0].pricing.basePrice * 10) + (products[1].pricing.basePrice * 20),
        gstTotal: ((products[0].pricing.basePrice * 10 * products[0].pricing.gstRate) / 100) + 
                  ((products[1].pricing.basePrice * 20 * products[1].pricing.gstRate) / 100),
        grandTotal: ((products[0].pricing.basePrice * 10) + (products[1].pricing.basePrice * 20)) * 1.18
      },
      status: 'shipped',
      approvalStatus: 'not_required',
      requiresApproval: false,
      deliveryDetails: {
        address: {
          street: '123 Industrial Area',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        expectedDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Order created' },
        { status: 'approved', timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Auto-approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order processing started' },
        { status: 'shipped', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Order shipped' }
      ]
    });

    // Order 2: Another shipped order
    const order2 = await Order.create({
      customerId: customer._id,
      placedBy: customerAdmin._id,
      locationId: customer.locations[0]._id,
      items: [
        {
          productId: products[2]._id,
          sku: products[2].sku,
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
      status: 'shipped',
      approvalStatus: 'not_required',
      requiresApproval: false,
      deliveryDetails: {
        address: {
          street: '123 Industrial Area',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        expectedDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000)
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Order created' },
        { status: 'approved', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Auto-approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Processing' },
        { status: 'shipped', timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Shipped' }
      ]
    });

    // Order 3: Processing status
    const order3 = await Order.create({
      customerId: customer._id,
      placedBy: purchaser._id,
      locationId: customer.locations[0]._id,
      items: [
        {
          productId: products[3]._id,
          sku: products[3].sku,
          name: products[3].name,
          quantity: 1,
          unitPrice: products[3].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[3].pricing.basePrice,
          gstRate: products[3].pricing.gstRate,
          gstAmount: (products[3].pricing.basePrice * products[3].pricing.gstRate) / 100,
          totalAmount: products[3].pricing.basePrice * (1 + products[3].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[3].pricing.basePrice,
        totalDiscount: 0,
        taxableAmount: products[3].pricing.basePrice,
        gstTotal: (products[3].pricing.basePrice * products[3].pricing.gstRate) / 100,
        grandTotal: products[3].pricing.basePrice * (1 + products[3].pricing.gstRate / 100)
      },
      status: 'processing',
      approvalStatus: 'not_required',
      requiresApproval: false,
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: purchaser._id, comments: 'Order created' },
        { status: 'approved', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: customerAdmin._id, comments: 'Approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000), updatedBy: adminUser._id, comments: 'Processing' }
      ]
    });

    // Order 4: Pending approval
    const order4 = await Order.create({
      customerId: customer._id,
      placedBy: purchaser._id,
      locationId: customer.locations[0]._id,
      items: [
        {
          productId: products[4]._id,
          sku: products[4].sku,
          name: products[4].name,
          quantity: 50,
          unitPrice: products[4].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[4].pricing.basePrice * 50,
          gstRate: products[4].pricing.gstRate,
          gstAmount: (products[4].pricing.basePrice * 50 * products[4].pricing.gstRate) / 100,
          totalAmount: (products[4].pricing.basePrice * 50) * (1 + products[4].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[4].pricing.basePrice * 50,
        totalDiscount: 0,
        taxableAmount: products[4].pricing.basePrice * 50,
        gstTotal: (products[4].pricing.basePrice * 50 * products[4].pricing.gstRate) / 100,
        grandTotal: (products[4].pricing.basePrice * 50) * (1 + products[4].pricing.gstRate / 100)
      },
      status: 'pending_approval',
      approvalStatus: 'pending',
      requiresApproval: true,
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: purchaser._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000), updatedBy: purchaser._id, comments: 'Submitted for approval' }
      ]
    });

    console.log('\n✅ All demo data seeded successfully!\n');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📋 LOGIN CREDENTIALS');
    console.log('═══════════════════════════════════════════════════════════\n');
    
    console.log('🔐 ADMIN DASHBOARD (http://localhost:3001)');
    console.log('   Super Admin:');
    console.log('   Email: admin@tradenxt.com');
    console.log('   Password: Admin123!\n');
    console.log('   Operations Admin:');
    console.log('   Email: ops@tradenxt.com');
    console.log('   Password: Ops123!\n');
    
    console.log('🛒 CUSTOMER WEB APP (http://localhost:5173)');
    console.log('   Customer Admin:');
    console.log('   Email: rajesh@abcmfg.com');
    console.log('   Password: Customer123!\n');
    console.log('   Purchaser:');
    console.log('   Email: purchaser@abcmfg.com');
    console.log('   Password: Purchaser123!\n');
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 SEEDED DATA SUMMARY');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log(`✓ Users: ${await User.countDocuments()} (2 admins, 2 customers)`);
    console.log(`✓ Customers: ${await Customer.countDocuments()}`);
    console.log(`✓ Categories: ${await Category.countDocuments()}`);
    console.log(`✓ Products: ${await Product.countDocuments()}`);
    console.log(`✓ Orders: ${await Order.countDocuments()}`);
    console.log(`  - Shipped (ready for delivery proof): 2`);
    console.log(`  - Processing: 1`);
    console.log(`  - Pending Approval: 1\n`);
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🧪 TESTING DELIVERY PROOF FEATURE');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log(`1. Login to web app as: rajesh@abcmfg.com`);
    console.log(`2. Go to Orders page`);
    console.log(`3. Open order: ${order1.orderNumber} (SHIPPED)`);
    console.log(`4. Upload delivery proof photo`);
    console.log(`5. Mark as delivered`);
    console.log(`6. Login to dashboard as: admin@tradenxt.com`);
    console.log(`7. View delivery proof in order details\n`);
    
    console.log('═══════════════════════════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error seeding data:', error);
    console.error(error.stack);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  seedAllData();
});
