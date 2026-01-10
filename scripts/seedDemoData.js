/**
 * Seed Demo Data Script
 * Creates demo data with correct RBAC structure:
 * - SUPER_ADMIN: Dashboard access only
 * - CENTRAL_ADMIN: Full access for customer company
 * - BRANCH_ADMIN: View and buy products, limited access
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const BudgetEnhancementRequest = require('../src/models/BudgetEnhancementRequest');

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
      CustomerProductCatalog.deleteMany({}),
      BudgetEnhancementRequest.deleteMany({})
    ]);

    // ═══════════════════════════════════════════════════════════
    // 1. CREATE SUPER ADMIN (Dashboard Only)
    // ═══════════════════════════════════════════════════════════
    console.log('👤 Creating Super Admin...');
    const superAdmin = await User.create({
      email: 'admin@tradenxt.com',
      password: 'tradenxt123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      isActive: true
    });

    // ═══════════════════════════════════════════════════════════
    // 2. CREATE CATEGORIES
    // ═══════════════════════════════════════════════════════════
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

    // ═══════════════════════════════════════════════════════════
    // 3. CREATE PRODUCTS
    // ═══════════════════════════════════════════════════════════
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


    // ═══════════════════════════════════════════════════════════
    // 4. CREATE MAIN CUSTOMER (Company)
    // ═══════════════════════════════════════════════════════════
    console.log('🏢 Creating main customer company...');
    const mainCustomer = await Customer.create({
      companyName: 'ABC Manufacturing Ltd',
      customerCode: 'CUST001',
      customerType: 'main_admin',
      gstNumber: '29ABCDE1234F1Z5',
      panNumber: 'ABCDE1234F',
      contactDetails: {
        primaryContact: 'Rajesh Kumar',
        email: 'info@abcmfg.com',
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
        shipping: [{
          name: 'Head Office',
          street: '123 Industrial Area, Phase 1',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          isDefault: true
        }]
      },
      settings: {
        accessModes: ['web', 'mobile'],
        approvalRequired: true,
        autoApprovalLimit: 50000,
        maxOrderValue: 500000
      },
      isActive: true
    });

    // ═══════════════════════════════════════════════════════════
    // 5. CREATE BRANCHES
    // ═══════════════════════════════════════════════════════════
    console.log('🏭 Creating branches...');
    
    // Branch 1: Mumbai Plant
    const branch1 = await Customer.create({
      companyName: 'ABC Manufacturing Ltd - Mumbai Plant',
      branchName: 'Mumbai Plant',
      branchCode: 'MUM001',
      customerType: 'branch',
      parentCustomerId: mainCustomer._id,
      mainAdminId: mainCustomer._id,
      gstNumber: '27ABCDE1234F1Z5',
      contactDetails: {
        primaryContact: 'Amit Sharma',
        email: 'mumbai@abcmfg.com',
        phone: '9876543220'
      },
      addresses: {
        billing: {
          street: '456 MIDC Industrial Area',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400093',
          country: 'India'
        },
        shipping: [{
          name: 'Mumbai Plant',
          street: '456 MIDC Industrial Area',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400093',
          isDefault: true
        }]
      },
      locations: [{
        name: 'Mumbai Plant',
        type: 'plant',
        address: {
          street: '456 MIDC Industrial Area',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400093'
        },
        monthlyBudget: 200000,
        budgetUsed: 0,
        budgetPeriod: 'monthly',
        isActive: true
      }],
      settings: {
        accessModes: ['web'],
        approvalRequired: true
      },
      isActive: true
    });

    // Branch 2: Pune Warehouse
    const branch2 = await Customer.create({
      companyName: 'ABC Manufacturing Ltd - Pune Warehouse',
      branchName: 'Pune Warehouse',
      branchCode: 'PUN001',
      customerType: 'branch',
      parentCustomerId: mainCustomer._id,
      mainAdminId: mainCustomer._id,
      gstNumber: '27ABCDE1234F2Z6',
      contactDetails: {
        primaryContact: 'Priya Patel',
        email: 'pune@abcmfg.com',
        phone: '9876543230'
      },
      addresses: {
        billing: {
          street: '789 Hinjewadi IT Park',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411057',
          country: 'India'
        },
        shipping: [{
          name: 'Pune Warehouse',
          street: '789 Hinjewadi IT Park',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411057',
          isDefault: true
        }]
      },
      locations: [{
        name: 'Pune Warehouse',
        type: 'warehouse',
        address: {
          street: '789 Hinjewadi IT Park',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411057'
        },
        monthlyBudget: 150000,
        budgetUsed: 0,
        budgetPeriod: 'monthly',
        isActive: true
      }],
      settings: {
        accessModes: ['web'],
        approvalRequired: true
      },
      isActive: true
    });


    // ═══════════════════════════════════════════════════════════
    // 6. CREATE CENTRAL ADMIN (Full access for customer company)
    // ═══════════════════════════════════════════════════════════
    console.log('👥 Creating Central Admin...');
    const centralAdmin = await User.create({
      email: 'central@testcompany.com',
      password: 'Test@123',
      firstName: 'Rajesh',
      lastName: 'Kumar',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: mainCustomer._id,
      branchIds: [branch1._id, branch2._id],
      canApproveOrders: true,
      canCreateBranches: true,
      isActive: true
    });

    // ═══════════════════════════════════════════════════════════
    // 7. CREATE BRANCH ADMINS (Limited access)
    // ═══════════════════════════════════════════════════════════
    console.log('👥 Creating Branch Admins...');
    
    // Branch Admin 1: Mumbai Plant
    const branchAdmin1 = await User.create({
      email: 'branch@testcompany.com',
      password: 'Test@123',
      firstName: 'Amit',
      lastName: 'Sharma',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branch1._id,
      branchIds: [branch1._id],
      canApproveOrders: false,
      canCreateBranches: false,
      locationAccess: [{
        locationId: branch1.locations[0]._id,
        permissions: ['view', 'order']
      }],
      isActive: true
    });

    // Branch Admin 2: Pune Warehouse
    const branchAdmin2 = await User.create({
      email: 'pune.branch@testcompany.com',
      password: 'Test@123',
      firstName: 'Priya',
      lastName: 'Patel',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branch2._id,
      branchIds: [branch2._id],
      canApproveOrders: false,
      canCreateBranches: false,
      locationAccess: [{
        locationId: branch2.locations[0]._id,
        permissions: ['view', 'order']
      }],
      isActive: true
    });

    // ═══════════════════════════════════════════════════════════
    // 8. CREATE CUSTOMER PRODUCT CATALOG
    // ═══════════════════════════════════════════════════════════
    console.log('📋 Creating customer catalog...');
    for (const product of products) {
      await CustomerProductCatalog.create({
        customerId: mainCustomer._id,
        productId: product._id,
        customPrice: product.pricing.basePrice * 0.9, // 10% discount
        isActive: true
      });
    }


    // ═══════════════════════════════════════════════════════════
    // 9. CREATE SAMPLE ORDERS
    // ═══════════════════════════════════════════════════════════
    console.log('📝 Creating sample orders...');
    
    // Order 1: Pending approval from branch admin (Mumbai)
    const order1 = await Order.create({
      customerId: mainCustomer._id,
      placedBy: branchAdmin1._id,
      branchId: branch1._id,
      locationId: branch1.locations[0]._id,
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
        }
      ],
      totals: {
        subtotal: products[0].pricing.basePrice * 10,
        totalDiscount: 0,
        taxableAmount: products[0].pricing.basePrice * 10,
        gstTotal: (products[0].pricing.basePrice * 10 * products[0].pricing.gstRate) / 100,
        grandTotal: (products[0].pricing.basePrice * 10) * (1 + products[0].pricing.gstRate / 100)
      },
      status: 'pending_approval',
      approvalStatus: 'pending',
      requiresApproval: true,
      deliveryDetails: {
        address: branch1.addresses.shipping[0]
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Order created by branch admin' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Submitted for central admin approval' }
      ]
    });

    // Order 2: Approved by central admin, pending dashboard approval
    const order2 = await Order.create({
      customerId: mainCustomer._id,
      placedBy: branchAdmin1._id,
      branchId: branch1._id,
      locationId: branch1.locations[0]._id,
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
      status: 'approved',
      approvalStatus: 'approved',
      requiresApproval: true,
      approvedBy: centralAdmin._id,
      approvedAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      deliveryDetails: {
        address: branch1.addresses.shipping[0]
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Submitted for approval' },
        { status: 'approved', timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000), updatedBy: centralAdmin._id, comments: 'Approved by central admin, forwarded to dashboard' }
      ]
    });

    // Order 3: Processing (approved by dashboard)
    const order3 = await Order.create({
      customerId: mainCustomer._id,
      placedBy: branchAdmin2._id,
      branchId: branch2._id,
      locationId: branch2.locations[0]._id,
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
      approvalStatus: 'approved',
      requiresApproval: true,
      approvedBy: centralAdmin._id,
      approvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      deliveryDetails: {
        address: branch2.addresses.shipping[0]
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin2._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin2._id, comments: 'Submitted for approval' },
        { status: 'approved', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: centralAdmin._id, comments: 'Approved by central admin' },
        { status: 'processing', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: superAdmin._id, comments: 'Processing started by dashboard' }
      ]
    });

    // Order 4: Shipped (ready for delivery)
    const order4 = await Order.create({
      customerId: mainCustomer._id,
      placedBy: branchAdmin1._id,
      branchId: branch1._id,
      locationId: branch1.locations[0]._id,
      items: [
        {
          productId: products[4]._id,
          sku: products[4].sku,
          name: products[4].name,
          quantity: 20,
          unitPrice: products[4].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[4].pricing.basePrice * 20,
          gstRate: products[4].pricing.gstRate,
          gstAmount: (products[4].pricing.basePrice * 20 * products[4].pricing.gstRate) / 100,
          totalAmount: (products[4].pricing.basePrice * 20) * (1 + products[4].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[4].pricing.basePrice * 20,
        totalDiscount: 0,
        taxableAmount: products[4].pricing.basePrice * 20,
        gstTotal: (products[4].pricing.basePrice * 20 * products[4].pricing.gstRate) / 100,
        grandTotal: (products[4].pricing.basePrice * 20) * (1 + products[4].pricing.gstRate / 100)
      },
      status: 'shipped',
      approvalStatus: 'approved',
      requiresApproval: true,
      approvedBy: centralAdmin._id,
      approvedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      deliveryDetails: {
        address: branch1.addresses.shipping[0],
        expectedDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin1._id, comments: 'Submitted for approval' },
        { status: 'approved', timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), updatedBy: centralAdmin._id, comments: 'Approved' },
        { status: 'processing', timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), updatedBy: superAdmin._id, comments: 'Processing' },
        { status: 'shipped', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: superAdmin._id, comments: 'Shipped via courier' }
      ]
    });

    // Order 5: Rejected order
    const order5 = await Order.create({
      customerId: mainCustomer._id,
      placedBy: branchAdmin2._id,
      branchId: branch2._id,
      locationId: branch2.locations[0]._id,
      items: [
        {
          productId: products[1]._id,
          sku: products[1].sku,
          name: products[1].name,
          quantity: 100,
          unitPrice: products[1].pricing.basePrice,
          discountPercent: 0,
          discountAmount: 0,
          taxableAmount: products[1].pricing.basePrice * 100,
          gstRate: products[1].pricing.gstRate,
          gstAmount: (products[1].pricing.basePrice * 100 * products[1].pricing.gstRate) / 100,
          totalAmount: (products[1].pricing.basePrice * 100) * (1 + products[1].pricing.gstRate / 100)
        }
      ],
      totals: {
        subtotal: products[1].pricing.basePrice * 100,
        totalDiscount: 0,
        taxableAmount: products[1].pricing.basePrice * 100,
        gstTotal: (products[1].pricing.basePrice * 100 * products[1].pricing.gstRate) / 100,
        grandTotal: (products[1].pricing.basePrice * 100) * (1 + products[1].pricing.gstRate / 100)
      },
      status: 'rejected',
      approvalStatus: 'rejected',
      requiresApproval: true,
      rejectedBy: centralAdmin._id,
      rejectedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      rejectionReason: 'Quantity exceeds monthly budget allocation',
      deliveryDetails: {
        address: branch2.addresses.shipping[0]
      },
      timeline: [
        { status: 'draft', timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin2._id, comments: 'Order created' },
        { status: 'pending_approval', timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), updatedBy: branchAdmin2._id, comments: 'Submitted for approval' },
        { status: 'rejected', timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), updatedBy: centralAdmin._id, comments: 'Rejected: Quantity exceeds monthly budget allocation' }
      ]
    });


    // ═══════════════════════════════════════════════════════════
    // 10. CREATE BUDGET ENHANCEMENT REQUEST
    // ═══════════════════════════════════════════════════════════
    console.log('💰 Creating budget enhancement request...');
    await BudgetEnhancementRequest.create({
      branchId: branch1._id,
      customerId: mainCustomer._id,
      requestedBy: branchAdmin1._id,
      currentBudget: 200000,
      requestedAmount: 100000,
      justification: 'Increased production requirements for Q1. Need additional budget for raw materials and equipment.',
      status: 'pending',
      priority: 'high',
      requestType: 'increase'
    });

    // ═══════════════════════════════════════════════════════════
    // PRINT SUMMARY
    // ═══════════════════════════════════════════════════════════
    console.log('\n✅ All demo data seeded successfully!\n');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📋 LOGIN CREDENTIALS');
    console.log('═══════════════════════════════════════════════════════════\n');
    
    console.log('🔐 DASHBOARD (Super Admin Only)');
    console.log('   URL: http://localhost:3001');
    console.log('   ┌─────────────────────────────────────────────────────┐');
    console.log('   │ Email: admin@tradenxt.com                          │');
    console.log('   │ Password: tradenxt123                              │');
    console.log('   │ Role: SUPER_ADMIN                                  │');
    console.log('   └─────────────────────────────────────────────────────┘\n');
    
    console.log('🛒 WEB APPLICATION (Customer Portal)');
    console.log('   URL: http://localhost:5173\n');
    
    console.log('   Central Admin (Full Access):');
    console.log('   ┌─────────────────────────────────────────────────────┐');
    console.log('   │ Email: central@testcompany.com                     │');
    console.log('   │ Password: Test@123                                 │');
    console.log('   │ Role: CENTRAL_ADMIN                                │');
    console.log('   │ Access: All branches, approve orders, manage users │');
    console.log('   └─────────────────────────────────────────────────────┘\n');
    
    console.log('   Branch Admin - Mumbai Plant:');
    console.log('   ┌─────────────────────────────────────────────────────┐');
    console.log('   │ Email: branch@testcompany.com                      │');
    console.log('   │ Password: Test@123                                 │');
    console.log('   │ Role: BRANCH_ADMIN                                 │');
    console.log('   │ Access: View products, place orders (no pricing)  │');
    console.log('   └─────────────────────────────────────────────────────┘\n');
    
    console.log('   Branch Admin - Pune Warehouse:');
    console.log('   ┌─────────────────────────────────────────────────────┐');
    console.log('   │ Email: pune.branch@testcompany.com                 │');
    console.log('   │ Password: Test@123                                 │');
    console.log('   │ Role: BRANCH_ADMIN                                 │');
    console.log('   │ Access: View products, place orders (no pricing)  │');
    console.log('   └─────────────────────────────────────────────────────┘\n');
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 SEEDED DATA SUMMARY');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log(`✓ Users: ${await User.countDocuments()}`);
    console.log(`  - Super Admin: 1`);
    console.log(`  - Central Admin: 1`);
    console.log(`  - Branch Admins: 2`);
    console.log(`✓ Customers: ${await Customer.countDocuments()}`);
    console.log(`  - Main Company: 1`);
    console.log(`  - Branches: 2`);
    console.log(`✓ Categories: ${await Category.countDocuments()}`);
    console.log(`✓ Products: ${await Product.countDocuments()}`);
    console.log(`✓ Customer Catalog: ${await CustomerProductCatalog.countDocuments()} products assigned`);
    console.log(`✓ Orders: ${await Order.countDocuments()}`);
    console.log(`  - Pending Approval: 1`);
    console.log(`  - Approved (awaiting dashboard): 1`);
    console.log(`  - Processing: 1`);
    console.log(`  - Shipped: 1`);
    console.log(`  - Rejected: 1`);
    console.log(`✓ Budget Enhancement Requests: ${await BudgetEnhancementRequest.countDocuments()}\n`);
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🧪 TEST WORKFLOWS');
    console.log('═══════════════════════════════════════════════════════════\n');
    console.log('1. ORDER APPROVAL FLOW:');
    console.log('   Branch Admin → Central Admin → Dashboard');
    console.log('   - Login as branch@testcompany.com');
    console.log('   - Place new order');
    console.log('   - Login as central@testcompany.com');
    console.log('   - Approve order');
    console.log('   - Login to dashboard as admin@tradenxt.com');
    console.log('   - Process order\n');
    
    console.log('2. BUDGET ENHANCEMENT FLOW:');
    console.log('   - Login as branch@testcompany.com');
    console.log('   - Request budget increase');
    console.log('   - Login as central@testcompany.com');
    console.log('   - Approve/reject request\n');
    
    console.log('3. ROLE RESTRICTIONS:');
    console.log('   - Branch Admin cannot see pricing');
    console.log('   - Branch Admin cannot access user management');
    console.log('   - Central Admin has full access to their company\n');
    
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
