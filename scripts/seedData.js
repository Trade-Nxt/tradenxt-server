require('dotenv').config();
const mongoose = require('mongoose');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const Customer = require('../src/models/Customer');
const User = require('../src/models/User');
const Vendor = require('../src/models/Vendor');
const VendorMapping = require('../src/models/VendorMapping');
const VendorRateCard = require('../src/models/VendorRateCard');
const VendorRateContract = require('../src/models/VendorRateContract');
const CustomerProductCatalog = require('../src/models/CustomerProductCatalog');
const ClientRateCard = require('../src/models/ClientRateCard');

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
    console.log('✅ MongoDB connected');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Category data
const categories = [
  // Electronics
  { categoryId: 'EL-0001', level1MainCategory: 'Electronics', level2SubCategory: 'Cables & Connectors', level3ProductType: 'HDMI Cables', hsnCode: '85444900' },
  { categoryId: 'EL-0002', level1MainCategory: 'Electronics', level2SubCategory: 'Cables & Connectors', level3ProductType: 'USB Cables', hsnCode: '85444900' },
  { categoryId: 'EL-0003', level1MainCategory: 'Electronics', level2SubCategory: 'Sensors', level3ProductType: 'Temperature Sensors', hsnCode: '90258000' },
  { categoryId: 'EL-0004', level1MainCategory: 'Electronics', level2SubCategory: 'Sensors', level3ProductType: 'Pressure Sensors', hsnCode: '90262000' },
  { categoryId: 'EL-0005', level1MainCategory: 'Electronics', level2SubCategory: 'Controllers', level3ProductType: 'PLCs', hsnCode: '85371010' },
  
  // Industrial Equipment
  { categoryId: 'IE-0001', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Motors', level3ProductType: 'AC Motors', hsnCode: '85015100' },
  { categoryId: 'IE-0002', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Motors', level3ProductType: 'DC Motors', hsnCode: '85015200' },
  { categoryId: 'IE-0003', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Pumps', level3ProductType: 'Centrifugal Pumps', hsnCode: '84137010' },
  { categoryId: 'IE-0004', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Pumps', level3ProductType: 'Submersible Pumps', hsnCode: '84137090' },
  { categoryId: 'IE-0005', level1MainCategory: 'Industrial Equipment', level2SubCategory: 'Valves', level3ProductType: 'Ball Valves', hsnCode: '84818010' },
  
  // Safety Equipment
  { categoryId: 'SE-0001', level1MainCategory: 'Safety Equipment', level2SubCategory: 'PPE', level3ProductType: 'Safety Helmets', hsnCode: '65061010' },
  { categoryId: 'SE-0002', level1MainCategory: 'Safety Equipment', level2SubCategory: 'PPE', level3ProductType: 'Safety Gloves', hsnCode: '39262090' },
  { categoryId: 'SE-0003', level1MainCategory: 'Safety Equipment', level2SubCategory: 'PPE', level3ProductType: 'Safety Shoes', hsnCode: '64031200' },
  { categoryId: 'SE-0004', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Fire Safety', level3ProductType: 'Fire Extinguishers', hsnCode: '84241000' },
  { categoryId: 'SE-0005', level1MainCategory: 'Safety Equipment', level2SubCategory: 'Fire Safety', level3ProductType: 'Smoke Detectors', hsnCode: '85318090' },
  
  // Tools & Hardware
  { categoryId: 'TH-0001', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Hand Tools', level3ProductType: 'Wrenches', hsnCode: '82041100' },
  { categoryId: 'TH-0002', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Hand Tools', level3ProductType: 'Screwdrivers', hsnCode: '82054000' },
  { categoryId: 'TH-0003', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Power Tools', level3ProductType: 'Drills', hsnCode: '84672100' },
  { categoryId: 'TH-0004', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Power Tools', level3ProductType: 'Grinders', hsnCode: '84672900' },
  { categoryId: 'TH-0005', level1MainCategory: 'Tools & Hardware', level2SubCategory: 'Fasteners', level3ProductType: 'Bolts & Nuts', hsnCode: '73181500' },
];

// Product data generator
const generateProducts = (categories) => {
  const products = [];
  
  // Product image mapping for realistic demo images
  const productImages = {
    'HDMI Cables': [
      'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?w=400&h=400&fit=crop'
    ],
    'USB Cables': [
      'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1625842268584-8f3296236761?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop'
    ],
    'Temperature Sensors': [
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop'
    ],
    'Pressure Sensors': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop'
    ],
    'PLCs': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop'
    ],
    'AC Motors': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop'
    ],
    'DC Motors': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop'
    ],
    'Centrifugal Pumps': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop'
    ],
    'Submersible Pumps': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop'
    ],
    'Ball Valves': [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1518709268805-4e9042af2176?w=400&h=400&fit=crop'
    ],
    'Safety Helmets': [
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=400&fit=crop'
    ],
    'Safety Gloves': [
      'https://images.unsplash.com/photo-1584464491033-06628f3a6b7b?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=400&fit=crop'
    ],
    'Safety Shoes': [
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=400&fit=crop'
    ],
    'Fire Extinguishers': [
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1584464491033-06628f3a6b7b?w=400&h=400&fit=crop'
    ],
    'Smoke Detectors': [
      'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=400&h=400&fit=crop'
    ],
    'Wrenches': [
      'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1609205807107-e8ec2120f9de?w=400&h=400&fit=crop'
    ],
    'Screwdrivers': [
      'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1609205807107-e8ec2120f9de?w=400&h=400&fit=crop'
    ],
    'Drills': [
      'https://images.unsplash.com/photo-1609205807107-e8ec2120f9de?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=400&h=400&fit=crop'
    ],
    'Grinders': [
      'https://images.unsplash.com/photo-1609205807107-e8ec2120f9de?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=400&h=400&fit=crop'
    ],
    'Bolts & Nuts': [
      'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?w=400&h=400&fit=crop',
      'https://images.unsplash.com/photo-1609205807107-e8ec2120f9de?w=400&h=400&fit=crop'
    ]
  };

  const productNames = {
    'HDMI Cables': ['HDMI Cable 2m', 'HDMI Cable 5m', 'HDMI Cable 10m', 'HDMI Cable 4K', 'HDMI Cable Premium'],
    'USB Cables': ['USB Type-C Cable', 'USB 3.0 Cable', 'USB Micro Cable', 'USB Mini Cable', 'USB Extension Cable'],
    'Temperature Sensors': ['Temperature Sensor DS18B20', 'Temperature Sensor PT100', 'Temperature Sensor K-Type', 'Temperature Sensor Digital', 'Temperature Sensor Wireless'],
    'Pressure Sensors': ['Pressure Sensor 0-10 Bar', 'Pressure Sensor 0-100 Bar', 'Pressure Sensor Digital', 'Pressure Sensor Analog', 'Pressure Sensor High Precision'],
    'PLCs': ['PLC Siemens S7-1200', 'PLC Allen Bradley', 'PLC Schneider M221', 'PLC Mitsubishi FX5U', 'PLC Delta DVP'],
    'AC Motors': ['1HP Industrial Motor', '2HP Industrial Motor', '3HP Industrial Motor', '5HP Industrial Motor', '10HP Industrial Motor'],
    'DC Motors': ['12V DC Motor', '24V DC Motor', '48V DC Motor', 'DC Motor with Encoder', 'DC Motor High Torque'],
    'Centrifugal Pumps': ['Centrifugal Pump 1HP', 'Centrifugal Pump 2HP', 'Centrifugal Pump 3HP', 'Centrifugal Pump 5HP', 'Centrifugal Pump Stainless Steel'],
    'Submersible Pumps': ['Submersible Pump 1HP', 'Submersible Pump 2HP', 'Submersible Pump 3HP', 'Submersible Pump 5HP', 'Submersible Pump Borewell'],
    'Ball Valves': ['Ball Valve 1/2 inch', 'Ball Valve 1 inch', 'Ball Valve 2 inch', 'Ball Valve Stainless Steel', 'Ball Valve Brass'],
    'Safety Helmets': ['Safety Helmet White', 'Safety Helmet Yellow', 'Safety Helmet Red', 'Safety Helmet with Visor', 'Safety Helmet Ventilated'],
    'Safety Gloves': ['Safety Gloves Leather', 'Safety Gloves Nitrile', 'Safety Gloves Cut Resistant', 'Safety Gloves Heat Resistant', 'Safety Gloves Chemical Resistant'],
    'Safety Shoes': ['Safety Shoes Steel Toe', 'Safety Shoes Leather', 'Safety Shoes Waterproof', 'Safety Shoes High Ankle', 'Safety Shoes Composite Toe'],
    'Fire Extinguishers': ['Fire Extinguisher 2kg', 'Fire Extinguisher 4kg', 'Fire Extinguisher 6kg', 'Fire Extinguisher CO2', 'Fire Extinguisher Foam'],
    'Smoke Detectors': ['Smoke Detector Wired', 'Smoke Detector Wireless', 'Smoke Detector Battery', 'Smoke Detector Photoelectric', 'Smoke Detector Ionization'],
    'Wrenches': ['Wrench Set 12pc', 'Adjustable Wrench 10 inch', 'Torque Wrench', 'Pipe Wrench', 'Socket Wrench Set'],
    'Screwdrivers': ['Screwdriver Set 6pc', 'Phillips Screwdriver', 'Flathead Screwdriver', 'Precision Screwdriver Set', 'Magnetic Screwdriver'],
    'Drills': ['Cordless Drill 12V', 'Cordless Drill 18V', 'Impact Drill', 'Hammer Drill', 'Drill Bit Set'],
    'Grinders': ['Angle Grinder 4 inch', 'Angle Grinder 5 inch', 'Bench Grinder', 'Die Grinder', 'Grinder with Accessories'],
    'Bolts & Nuts': ['Hex Bolt M8', 'Hex Bolt M10', 'Hex Bolt M12', 'Nut Bolt Set', 'Stainless Steel Bolts']
  };

  const brands = ['Bosch', 'Siemens', 'ABB', 'Schneider', 'Honeywell', 'Mitsubishi', 'Allen Bradley', 'Delta', 'Omron', 'Phoenix Contact'];
  
  categories.forEach(category => {
    const names = productNames[category.level3ProductType] || [`${category.level3ProductType} Item 1`, `${category.level3ProductType} Item 2`];
    const categoryImages = productImages[category.level3ProductType] || [
      'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=400&h=400&fit=crop'
    ];
    
    names.forEach((name, index) => {
      const basePrice = Math.floor(Math.random() * 10000) + 100;
      const imageIndex = index % categoryImages.length;
      
      products.push({
        name,
        description: `High quality ${name} for industrial and commercial use. Manufactured to international standards.`,
        shortDescription: `Premium ${category.level3ProductType}`,
        categoryId: null, // Will be set after category creation
        categoryData: category,
        brand: brands[Math.floor(Math.random() * brands.length)],
        specifications: [
          { name: 'Material', value: 'Industrial Grade', unit: '' },
          { name: 'Warranty', value: '1', unit: 'Year' },
          { name: 'Certification', value: 'ISO 9001', unit: '' }
        ],
        images: [{
          url: categoryImages[imageIndex],
          alt: name,
          isPrimary: true
        }],
        pricing: {
          basePrice,
          mrp: Math.floor(basePrice * 1.2),
          gstRate: 18,
          hsnCode: category.hsnCode
        },
        inventory: {
          unit: 'piece',
          minOrderQty: 1,
          maxOrderQty: 100,
          stockStatus: 'in_stock'
        },
        tags: [category.level1MainCategory, category.level2SubCategory],
        isActive: true
      });
    });
  });

  return products;
};

// Company data
const companies = [
  {
    companyName: 'TechCorp Industries',
    gstNumber: '29ABCDE1234F1Z5',
    panNumber: 'ABCDE1234F',
    contactDetails: {
      primaryContact: 'Rajesh Kumar',
      email: 'admin@techcorp.com',
      phone: '+91-9876543210',
      alternatePhone: '+91-9876543211'
    },
    addresses: {
      billing: {
        street: '123 Industrial Area',
        city: 'Bangalore',
        state: 'Karnataka',
        pincode: '560001',
        country: 'India'
      }
    },
    branches: [
      { name: 'TechCorp Mumbai', city: 'Mumbai', state: 'Maharashtra', code: 'BR001' },
      { name: 'TechCorp Delhi', city: 'Delhi', state: 'Delhi', code: 'BR002' }
    ]
  },
  {
    companyName: 'Global Manufacturing Ltd',
    gstNumber: '27FGHIJ5678K2L6',
    panNumber: 'FGHIJ5678K',
    contactDetails: {
      primaryContact: 'Priya Sharma',
      email: 'admin@globalmanuf.com',
      phone: '+91-9876543220',
      alternatePhone: '+91-9876543221'
    },
    addresses: {
      billing: {
        street: '456 Tech Park',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
        country: 'India'
      }
    },
    branches: [
      { name: 'Global Pune Branch 1', city: 'Pune', state: 'Maharashtra', code: 'BR003' },
      { name: 'Global Pune Branch 2', city: 'Pune', state: 'Maharashtra', code: 'BR004' }
    ]
  },
  {
    companyName: 'Precision Engineering Co',
    gstNumber: '33KLMNO9012P3Q7',
    panNumber: 'KLMNO9012P',
    contactDetails: {
      primaryContact: 'Amit Patel',
      email: 'admin@precision.com',
      phone: '+91-9876543230',
      alternatePhone: '+91-9876543231'
    },
    addresses: {
      billing: {
        street: '789 Engineering Complex',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: '600001',
        country: 'India'
      }
    },
    branches: [
      { name: 'Precision Chennai South', city: 'Chennai', state: 'Tamil Nadu', code: 'BR005' }
    ]
  },
  {
    companyName: 'Industrial Solutions Inc',
    gstNumber: '24PQRST3456U4V8',
    panNumber: 'PQRST3456U',
    contactDetails: {
      primaryContact: 'Sunita Reddy',
      email: 'admin@indsolutions.com',
      phone: '+91-9876543240',
      alternatePhone: '+91-9876543241'
    },
    addresses: {
      billing: {
        street: '321 Business District',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500001',
        country: 'India'
      }
    },
    branches: [
      { name: 'Industrial Hyderabad East', city: 'Hyderabad', state: 'Telangana', code: 'BR006' },
      { name: 'Industrial Hyderabad West', city: 'Hyderabad', state: 'Telangana', code: 'BR007' }
    ]
  },
  {
    companyName: 'Advanced Systems Pvt Ltd',
    gstNumber: '09VWXYZ7890A5B9',
    panNumber: 'VWXYZ7890A',
    contactDetails: {
      primaryContact: 'Vikram Singh',
      email: 'admin@advancedsys.com',
      phone: '+91-9876543250',
      alternatePhone: '+91-9876543251'
    },
    addresses: {
      billing: {
        street: '654 IT Park',
        city: 'Kolkata',
        state: 'West Bengal',
        pincode: '700001',
        country: 'India'
      }
    },
    branches: [
      { name: 'Advanced Kolkata North', city: 'Kolkata', state: 'West Bengal', code: 'BR008' }
    ]
  }
];

// Clean database
const cleanDatabase = async () => {
  console.log('🧹 Cleaning database...');
  
  // Get all collections
  const collections = await mongoose.connection.db.collections();
  
  // Drop all collections except system collections
  for (const collection of collections) {
    if (!collection.collectionName.startsWith('system.')) {
      try {
        await collection.drop();
        console.log(`   ✓ Dropped collection: ${collection.collectionName}`);
      } catch (error) {
        // Ignore errors if collection doesn't exist
        if (error.code !== 26) { // 26 = NamespaceNotFound
          console.log(`   ⚠ Could not drop ${collection.collectionName}: ${error.message}`);
        }
      }
    }
  }
  
  console.log('✅ Database cleaned - all collections dropped');
};

// Seed categories
const seedCategories = async () => {
  console.log('📁 Seeding categories...');
  const createdCategories = await Category.insertMany(categories);
  console.log(`✅ Created ${createdCategories.length} categories`);
  return createdCategories;
};

// Seed products
const seedProducts = async (createdCategories) => {
  console.log('📦 Seeding products...');
  const productData = generateProducts(categories);
  
  // Map category IDs and generate SKUs manually
  const productsWithCategoryIds = productData.map((product, index) => {
    const category = createdCategories.find(c => 
      c.categoryId === product.categoryData.categoryId
    );
    return {
      ...product,
      categoryId: category._id,
      categoryData: undefined,
      sku: `PRD${String(index + 1).padStart(4, '0')}` // Generate SKU manually
    };
  });

  // Use individual saves to ensure pre-save hooks run, or create one by one
  const createdProducts = [];
  for (const productData of productsWithCategoryIds) {
    try {
      const product = await Product.create(productData);
      createdProducts.push(product);
    } catch (error) {
      console.error(`Error creating product ${productData.name}:`, error.message);
    }
  }
  
  console.log(`✅ Created ${createdProducts.length} products`);
  return createdProducts;
};

// Seed companies with branches and users
const seedCompanies = async (createdProducts) => {
  console.log('🏢 Seeding companies...');
  const allCustomers = [];
  const allUsers = [];

  for (const companyData of companies) {
    // Create main company
    const company = await Customer.create({
      companyName: companyData.companyName,
      customerType: 'main_admin',
      gstNumber: companyData.gstNumber,
      panNumber: companyData.panNumber,
      contactDetails: companyData.contactDetails,
      addresses: companyData.addresses,
      settings: {
        accessModes: ['web', 'mobile'],
        paymentTerms: 'net_30',
        approvalRequired: true,
        maxOrderValue: 1000000,
        autoApprovalLimit: 50000
      },
      isActive: true
    });
    allCustomers.push(company);
    console.log(`  ✅ Created company: ${company.companyName}`);

    // Create 2 central admins for each company
    for (let i = 1; i <= 2; i++) {
      const centralAdmin = await User.create({
        email: `central${i}@${companyData.contactDetails.email.split('@')[1]}`,
        password: 'password123',
        firstName: `Central${i}`,
        lastName: companyData.contactDetails.primaryContact.split(' ')[1] || 'Admin',
        phone: companyData.contactDetails.phone,
        role: 'central_admin',
        userType: 'central_admin',
        customerId: company._id,
        canApproveOrders: true,
        canCreateBranches: true,
        isActive: true
      });
      allUsers.push(centralAdmin);
      console.log(`    ✅ Created central admin: ${centralAdmin.email}`);
    }

    // Create branches
    for (const branchData of companyData.branches) {
      const branch = await Customer.create({
        companyName: branchData.name,
        branchName: branchData.name,
        branchCode: branchData.code, // Use static branch code
        customerType: 'branch',
        parentCustomerId: company._id,
        mainAdminId: company._id,
        contactDetails: {
          primaryContact: `${branchData.name} Manager`,
          email: `${branchData.name.toLowerCase().replace(/\s+/g, '')}@${companyData.contactDetails.email.split('@')[1]}`,
          phone: companyData.contactDetails.phone
        },
        addresses: {
          billing: {
            street: '100 Branch Street',
            city: branchData.city,
            state: branchData.state,
            pincode: '000000',
            country: 'India'
          }
        },
        isActive: true
      });
      allCustomers.push(branch);
      console.log(`    ✅ Created branch: ${branch.branchName} (${branch.branchCode})`);

      // Create 2 branch admins for each branch
      for (let i = 1; i <= 2; i++) {
        const branchAdmin = await User.create({
          email: `branch${i}.${branch.branchCode.toLowerCase()}@${companyData.contactDetails.email.split('@')[1]}`,
          password: 'password123',
          firstName: `Branch${i}`,
          lastName: branchData.name.split(' ')[0],
          phone: companyData.contactDetails.phone,
          role: 'branch_admin',
          userType: 'branch_admin',
          customerId: company._id,
          branchId: branch._id,
          canApproveOrders: false,
          canCreateBranches: false,
          isActive: true
        });
        allUsers.push(branchAdmin);
        console.log(`      ✅ Created branch admin: ${branchAdmin.email}`);
      }
    }

    // Create customer product catalog entries (custom pricing)
    const catalogEntries = createdProducts.slice(0, 50).map(product => ({
      customerId: company._id,
      productId: product._id,
      customPrice: Math.floor(product.pricing.basePrice * (0.85 + Math.random() * 0.15)), // 85-100% of base price
      isActive: true
    }));
    await CustomerProductCatalog.insertMany(catalogEntries);
    console.log(`    ✅ Created ${catalogEntries.length} catalog entries for ${company.companyName}`);
  }

  console.log(`✅ Created ${allCustomers.length} customers (companies + branches)`);
  console.log(`✅ Created ${allUsers.length} users`);
  return { customers: allCustomers, users: allUsers };
};

// Main seed function
const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seeding...\n');
    
    await connectDB();
    await cleanDatabase();
    
    const createdCategories = await seedCategories();
    const createdProducts = await seedProducts(createdCategories);
    const { customers, users } = await seedCompanies(createdProducts);
    
    // Create super admin
    await User.create({
      email: 'admin@tradenxt.com',
      password: 'Admin@123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      isActive: true
    });
    console.log('✅ Created super admin: admin@tradenxt.com / Admin@123');

    // Ensure all users are active (fix for any inactive users)
    console.log('\n�  Ensuring all users are active...');
    const activationResult = await User.updateMany(
      { isActive: { $ne: true } },
      { $set: { isActive: true } }
    );
    if (activationResult.modifiedCount > 0) {
      console.log(`✅ Activated ${activationResult.modifiedCount} inactive users`);
    } else {
      console.log('✅ All users are already active');
    }
    
    // ── Vendor Mappings (required for comparison) ──
    const allCategoryIds = createdCategories.map(c => c._id);
    const mainCustomers = customers.filter(c => c.customerType === 'main_admin');

    // ── Vendor 1: TradeNXT Supplies ── linked to TechCorp + Global Manufacturing
    const vendor1 = await Vendor.create({
      companyName: 'TradeNXT Supplies Pvt Ltd',
      gstin: '29AABCT1234F1ZP',
      pan: 'AABCT1234F',
      ownerType: 'tradenxt',
      contactPerson: {
        name: 'TradeNXT Vendor',
        email: 'vendor1@tradenext.com',
        phone: '+91-9876500001',
        designation: 'Manager'
      },
      address: {
        addressLine1: '100 Vendor Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        country: 'India'
      },
      bankDetails: {
        accountName: 'TradeNXT Supplies Pvt Ltd',
        accountNumber: '1234567890',
        ifscCode: 'SBIN0001234',
        bankName: 'State Bank of India',
        branch: 'Mumbai Main'
      },
      serviceableCities: ['Mumbai', 'Pune', 'Bangalore', 'Delhi', 'Chennai'],
      serviceableStates: ['Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu'],
      performance: {
        totalOrders: 120,
        completedOrders: 110,
        cancelledOrders: 3,
        rejectedOrders: 7,
        averageRating: 4.5,
        onTimeDeliveryRate: 92,
        acceptanceRate: 95,
        slaComplianceRate: 90
      },
      leadTimeDays: 7,
      paymentTerms: 'Net 30',
      status: 'active',
      isActive: true,
      portalAccess: true
    });
    console.log('✅ Created vendor 1: TradeNXT Supplies Pvt Ltd');

    // Username: tradenxt-ven0001 (first tradenxt-managed vendor)
    await User.create({
      username: 'tradenxt-ven0001',
      email: 'vendor1@tradenext.com',
      password: 'password123',
      passwordSetAt: new Date(),
      firstName: 'TradeNXT',
      lastName: 'Vendor',
      role: 'vendor',
      userType: 'vendor',
      vendorId: vendor1._id,
      vendorClientId: null,
      isActive: true
    });
    console.log('✅ Created vendor user: username=tradenxt-ven0001 / password123');

    // ── Vendor 2: Sharma Industrial Supplies ── linked to Precision + Industrial Solutions
    const vendor2 = await Vendor.create({
      companyName: 'Sharma Industrial Supplies',
      gstin: '27AABCS5678G1Z3',
      pan: 'AABCS5678G',
      ownerType: 'tradenxt',
      contactPerson: {
        name: 'Vikram Sharma',
        email: 'vendor2@tradenext.com',
        phone: '+91-9876500002',
        designation: 'Sales Director'
      },
      address: {
        addressLine1: '45 Industrial Estate, Andheri East',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400069',
        country: 'India'
      },
      bankDetails: {
        accountName: 'Sharma Industrial Supplies',
        accountNumber: '9876543210',
        ifscCode: 'HDFC0005678',
        bankName: 'HDFC Bank',
        branch: 'Andheri East'
      },
      serviceableCities: ['Mumbai', 'Pune', 'Bangalore', 'Delhi', 'Chennai', 'Hyderabad'],
      serviceableStates: ['Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu', 'Telangana'],
      performance: {
        totalOrders: 85,
        completedOrders: 78,
        cancelledOrders: 2,
        rejectedOrders: 5,
        averageRating: 4.2,
        onTimeDeliveryRate: 88,
        acceptanceRate: 92,
        slaComplianceRate: 85
      },
      leadTimeDays: 5,
      paymentTerms: 'Net 30',
      status: 'active',
      isActive: true,
      portalAccess: true
    });
    console.log('✅ Created vendor 2: Sharma Industrial Supplies');

    // Username: tradenxt-Ven0002 (second tradenxt-managed vendor, no password yet)
    await User.create({
      username: 'tradenxt-ven0002',
      email: 'vendor2@tradenext.com',
      // No password — credential creation pending
      firstName: 'Vikram',
      lastName: 'Sharma',
      role: 'vendor',
      userType: 'vendor',
      vendorId: vendor2._id,
      vendorClientId: null,
      isActive: true
    });
    console.log('✅ Created vendor user: username=tradenxt-ven0002 (credential pending)');

    // ── BYV Vendors: client-owned, scoped per client ──
    // Enable BYV for TechCorp and Global Manufacturing
    const techcorp = mainCustomers.find(c => c.companyName === 'TechCorp Industries');
    const globalManuf = mainCustomers.find(c => c.companyName === 'Global Manufacturing Ltd');

    await Customer.findByIdAndUpdate(techcorp._id, { 'settings.byvEnabled': true });
    await Customer.findByIdAndUpdate(globalManuf._id, { 'settings.byvEnabled': true });
    console.log('✅ BYV enabled for TechCorp Industries and Global Manufacturing Ltd');

    // TechCorp BYV Vendor 1 — with password
    const byvVendor1 = await Vendor.create({
      companyName: 'TechCorp Preferred Supplies',
      ownerType: 'client',
      ownerClientId: techcorp._id,
      contactPerson: { name: 'Suresh Nair', email: 'suresh@tcpsupplies.com', phone: '+91-9876500010' },
      address: { addressLine1: '10 Vendor Lane', city: 'Bangalore', state: 'Karnataka', pincode: '560001', country: 'India' },
      bankDetails: { accountName: 'TechCorp Preferred Supplies', accountNumber: '1111222233', ifscCode: 'ICIC0001111', bankName: 'ICICI Bank', branch: 'Bangalore' },
      leadTimeDays: 4,
      paymentTerms: 'Net 30',
      status: 'active',
      isActive: true,
      portalAccess: true
    });
    // Username: techcorp-ven0001 (first vendor under TechCorp)
    await User.create({
      username: 'techcorp-ven0001',
      email: 'suresh@tcpsupplies.com',
      password: 'password123',
      passwordSetAt: new Date(),
      firstName: 'Suresh',
      lastName: 'Nair',
      role: 'vendor',
      userType: 'vendor',
      vendorId: byvVendor1._id,
      vendorClientId: techcorp._id,
      isActive: true
    });
    console.log('✅ Created BYV vendor: TechCorp Preferred Supplies | username=techcorp-ven0001 / password123');

    // TechCorp BYV Vendor 2 — no password yet
    const byvVendor2 = await Vendor.create({
      companyName: 'TechCorp Logistics Partner',
      ownerType: 'client',
      ownerClientId: techcorp._id,
      contactPerson: { name: 'Meena Iyer', email: 'meena@tclpartner.com', phone: '+91-9876500011' },
      address: { addressLine1: '22 Logistics Park', city: 'Pune', state: 'Maharashtra', pincode: '411001', country: 'India' },
      bankDetails: { accountName: 'TechCorp Logistics Partner', accountNumber: '4444555566', ifscCode: 'HDFC0004444', bankName: 'HDFC Bank', branch: 'Pune' },
      leadTimeDays: 3,
      paymentTerms: 'Net 15',
      status: 'active',
      isActive: true,
      portalAccess: true
    });
    // Username: techcorp-Ven0002 (second vendor under TechCorp, no password)
    await User.create({
      username: 'techcorp-ven0002',
      email: 'meena@tclpartner.com',
      // No password — credential creation pending
      firstName: 'Meena',
      lastName: 'Iyer',
      role: 'vendor',
      userType: 'vendor',
      vendorId: byvVendor2._id,
      vendorClientId: techcorp._id,
      isActive: true
    });
    console.log('✅ Created BYV vendor: TechCorp Logistics Partner | username=techcorp-ven0002 (credential pending)');

    // Global Manufacturing BYV Vendor 1 — with password
    const byvVendor3 = await Vendor.create({
      companyName: 'Global Mfg Exclusive Vendor',
      ownerType: 'client',
      ownerClientId: globalManuf._id,
      contactPerson: { name: 'Ravi Desai', email: 'ravi@gmexclusive.com', phone: '+91-9876500020' },
      address: { addressLine1: '5 Industrial Zone', city: 'Pune', state: 'Maharashtra', pincode: '411002', country: 'India' },
      bankDetails: { accountName: 'Global Mfg Exclusive Vendor', accountNumber: '7777888899', ifscCode: 'SBIN0007777', bankName: 'SBI', branch: 'Pune' },
      leadTimeDays: 6,
      paymentTerms: 'Net 45',
      status: 'active',
      isActive: true,
      portalAccess: true
    });
    // Username: global-ven0001 (first vendor under Global Manufacturing)
    await User.create({
      username: 'global-ven0001',
      email: 'ravi@gmexclusive.com',
      password: 'password123',
      passwordSetAt: new Date(),
      firstName: 'Ravi',
      lastName: 'Desai',
      role: 'vendor',
      userType: 'vendor',
      vendorId: byvVendor3._id,
      vendorClientId: globalManuf._id,
      isActive: true
    });
    console.log('✅ Created BYV vendor: Global Mfg Exclusive Vendor | username=global-ven0001 / password123');

    // Create VendorMappings for all BYV vendors
    for (const byvV of [byvVendor1, byvVendor2, byvVendor3]) {
      await VendorMapping.create({
        vendorId: byvV._id,
        categories: allCategoryIds.map(id => ({ categoryId: id, priority: 6, isActive: true })),
        serviceableLocations: { allIndia: true },
        isActive: true,
        leadTimeDays: byvV.leadTimeDays || 7
      });
    }
    console.log('✅ Created VendorMappings for 3 BYV vendors');

    // ── Vendor Mappings for tradenxt vendors ──
    await VendorMapping.create({
      vendorId: vendor1._id,
      categories: allCategoryIds.map(id => ({ categoryId: id, priority: 8, isActive: true })),
      serviceableLocations: {
        cities: ['Mumbai', 'Pune', 'Bangalore', 'Delhi', 'Chennai'],
        states: ['Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu'],
        pincodes: [],
        allIndia: true
      },
      capacity: { maxOrdersPerDay: 50, maxOrderValuePerDay: 1000000, currentOrdersToday: 0, currentValueToday: 0 },
      pricingTier: 'standard',
      minimumOrderValue: 5000,
      leadTimeDays: 7,
      isActive: true
    });
    console.log('✅ Created vendor mapping for: TradeNXT Supplies');

    await VendorMapping.create({
      vendorId: vendor2._id,
      categories: allCategoryIds.map(id => ({ categoryId: id, priority: 7, isActive: true })),
      serviceableLocations: {
        cities: ['Mumbai', 'Pune', 'Bangalore', 'Delhi', 'Chennai', 'Hyderabad'],
        states: ['Maharashtra', 'Karnataka', 'Delhi', 'Tamil Nadu', 'Telangana'],
        pincodes: [],
        allIndia: true
      },
      capacity: { maxOrdersPerDay: 60, maxOrderValuePerDay: 1200000, currentOrdersToday: 0, currentValueToday: 0 },
      pricingTier: 'competitive',
      minimumOrderValue: 2000,
      leadTimeDays: 5,
      isActive: true
    });
    console.log('✅ Created vendor mapping for: Sharma Industrial Supplies');

    // ── Rate Cards for both vendors, linked to clients ──
    const now = new Date();
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

    const randomPastDate = () => new Date(sixMonthsAgo.getTime() + Math.random() * (now.getTime() - sixMonthsAgo.getTime()));
    const randomFutureDate = (from) => new Date(from.getTime() + (180 + Math.random() * 185) * 24 * 60 * 60 * 1000);

    // 2 vendors × 5 clients × 10 products = 100 rate cards
    // Status distribution per card index (i = 0..9 across products):
    //   products 0-4  → active        (50 cards)
    //   products 5-6  → inactive      (20 cards)
    //   products 7-8  → pending_approval (20 cards)
    //   product  9    → rejected      (10 cards)
    const rateCardProducts = createdProducts.slice(0, 10);
    let rateCardCount = 0;

    const statusForProduct = (pi) => {
      if (pi <= 4) return 'active';
      if (pi <= 6) return 'inactive';
      if (pi <= 8) return 'pending_approval';
      return 'rejected';
    };

    const rejectionNotes = [
      'Price too high compared to market rate',
      'HSN code mismatch — please verify and resubmit',
      'Validity period too short, minimum 6 months required',
    ];

    for (let pi = 0; pi < rateCardProducts.length; pi++) {
      const product = rateCardProducts[pi];
      const basePrice1 = product.pricing.basePrice;
      const basePrice2 = Math.floor(basePrice1 * (0.88 + Math.random() * 0.12));
      const approvalStatus = statusForProduct(pi);

      for (const client of mainCustomers) {
        const clientMultiplier1 = 0.90 + Math.random() * 0.15;
        const clientMultiplier2 = 0.88 + Math.random() * 0.15;

        const extra1 = approvalStatus === 'rejected'
          ? { approvalNote: rejectionNotes[rateCardCount % rejectionNotes.length] }
          : {};
        const extra2 = approvalStatus === 'rejected'
          ? { approvalNote: rejectionNotes[(rateCardCount + 1) % rejectionNotes.length] }
          : {};

        const validFrom1 = randomPastDate();
        const validFrom2 = randomPastDate();

        await VendorRateCard.create({
          vendorId: vendor1._id,
          customerId: client._id,
          productId: product._id,
          basePrice: Math.floor(basePrice1 * clientMultiplier1),
          unit: 'pcs',
          hsnCode: product.pricing.hsnCode,
          gstRate: 18,
          moq: 1,
          leadTimeDays: 7,
          validFrom: validFrom1,
          validTo: randomFutureDate(validFrom1),
          approvalStatus,
          cityPricing: [
            { city: 'Mumbai', state: 'Maharashtra', price: Math.floor(basePrice1 * clientMultiplier1 * 0.93) },
            { city: 'Pune',   state: 'Maharashtra', price: Math.floor(basePrice1 * clientMultiplier1 * 0.96) },
            { city: 'Delhi',  state: 'Delhi',       price: Math.floor(basePrice1 * clientMultiplier1 * 1.08) },
          ],
          bulkSlabs: [
            { minQty: 10, maxQty: 49,   price: Math.floor(basePrice1 * clientMultiplier1 * 0.95) },
            { minQty: 50, maxQty: null, price: Math.floor(basePrice1 * clientMultiplier1 * 0.90) }
          ],
          notes: `Rate card for ${client.companyName}`,
          ...extra1
        });
        rateCardCount++;

        await VendorRateCard.create({
          vendorId: vendor2._id,
          customerId: client._id,
          productId: product._id,
          basePrice: Math.floor(basePrice2 * clientMultiplier2),
          unit: 'pcs',
          hsnCode: product.pricing.hsnCode,
          gstRate: 18,
          moq: 1,
          leadTimeDays: 5,
          validFrom: validFrom2,
          validTo: randomFutureDate(validFrom2),
          approvalStatus,
          cityPricing: [
            { city: 'Mumbai', state: 'Maharashtra', price: Math.floor(basePrice2 * clientMultiplier2 * 0.95) },
            { city: 'Delhi',  state: 'Delhi',       price: Math.floor(basePrice2 * clientMultiplier2 * 1.05) }
          ],
          bulkSlabs: [
            { minQty: 20, maxQty: null, price: Math.floor(basePrice2 * clientMultiplier2 * 0.92) }
          ],
          notes: `Rate card for ${client.companyName}`,
          ...extra2
        });
        rateCardCount++;
      }
    }
    console.log(`✅ Created ${rateCardCount} vendor rate cards (active: 50, inactive: 20, pending: 20, rejected: 10)`);

    // ── Vendor Rate Contracts (2 per vendor) ──
    const contractNow = new Date();
    const sixMonthsLater = new Date(contractNow.getTime() + 180 * 24 * 60 * 60 * 1000);
    const oneYearLater = new Date(contractNow.getTime() + 365 * 24 * 60 * 60 * 1000);
    const contractProducts = createdProducts.slice(0, 4);

    const vendorContractConfigs = [
      {
        vendor: vendor1,
        cities: ['Mumbai', 'Pune'],
        state: 'Maharashtra',
        leadTime: 7,
        paymentTerms: 'Net 30'
      },
      {
        vendor: vendor2,
        cities: ['Mumbai', 'Delhi'],
        state: 'Maharashtra',
        leadTime: 5,
        paymentTerms: 'Net 30'
      }
    ];

    for (const cfg of vendorContractConfigs) {
      const p1 = contractProducts[0], p2 = contractProducts[1];

      // Standard contract
      const std = await VendorRateContract.create({
        vendorId: cfg.vendor._id,
        title: `${cfg.vendor.companyName} - Standard Rate Contract`,
        description: `Standard pricing contract for ${cfg.vendor.companyName}`,
        items: [p1, p2].map((p, i) => ({
          productId: p._id,
          lockedPrice: Math.floor(p.pricing.basePrice * (0.85 + i * 0.05)),
          unit: p.inventory.unit,
          hsnCode: p.pricing.hsnCode,
          gstRate: p.pricing.gstRate,
          moq: p.inventory.minOrderQty,
          cityPricing: cfg.cities.map((city, ci) => ({
            city,
            state: cfg.state,
            price: Math.floor(p.pricing.basePrice * (0.83 + ci * 0.03))
          }))
        })),
        validFrom: contractNow,
        validTo: oneYearLater,
        paymentTerms: cfg.paymentTerms,
        deliveryTerms: `Delivery within ${cfg.leadTime} business days`,
        defaultLeadTimeDays: cfg.leadTime,
        status: 'active',
        approvedAt: contractNow
      });
      console.log(`✅ Created rate contract: ${std.contractNumber} - ${std.title}`);

      // Bulk contract
      const p3 = contractProducts[2], p4 = contractProducts[3];
      const bulk = await VendorRateContract.create({
        vendorId: cfg.vendor._id,
        title: `${cfg.vendor.companyName} - Bulk Rate Contract`,
        description: `Bulk/volume pricing contract for ${cfg.vendor.companyName}`,
        items: [p3, p4].map((p, i) => ({
          productId: p._id,
          lockedPrice: Math.floor(p.pricing.basePrice * (0.75 + i * 0.05)),
          unit: p.inventory.unit,
          hsnCode: p.pricing.hsnCode,
          gstRate: p.pricing.gstRate,
          moq: p.inventory.minOrderQty * 10,
          cityPricing: cfg.cities.map((city, ci) => ({
            city,
            state: cfg.state,
            price: Math.floor(p.pricing.basePrice * (0.73 + ci * 0.03))
          }))
        })),
        validFrom: contractNow,
        validTo: sixMonthsLater,
        paymentTerms: 'Net 45',
        deliveryTerms: `Bulk delivery within ${cfg.leadTime + 2} business days`,
        defaultLeadTimeDays: cfg.leadTime + 2,
        status: 'active',
        approvedAt: contractNow
      });
      console.log(`✅ Created rate contract: ${bulk.contractNumber} - ${bulk.title}`);
    }
    console.log('✅ Created 4 vendor rate contracts (2 per vendor)');

    // ── Client Rate Cards ──────────────────────────────────────────
    console.log('\n💳 Seeding Client Rate Cards...');
    let clientRateCardCount = 0;
    const clientRateCardValidTo = new Date();
    clientRateCardValidTo.setFullYear(clientRateCardValidTo.getFullYear() + 1);

    // Get main_admin customers and their branches
    const branchCustomers = customers.filter(c => c.customerType === 'branch');

    for (const mainCustomer of mainCustomers) {
      // Get branches for this customer
      const customerBranches = branchCustomers.filter(
        b => b.parentCustomerId?.toString() === mainCustomer._id.toString()
      );

      // Assign rate cards for first 20 products per customer (varied pricing)
      const productsForClient = createdProducts.slice(0, 20);

      for (let pi = 0; pi < productsForClient.length; pi++) {
        const product = productsForClient[pi];
        const productBasePrice = product.pricing.basePrice;

        // Client gets 80-95% of product base price
        const clientBasePrice = Math.floor(productBasePrice * (0.80 + Math.random() * 0.15));

        // Branch-wise overrides: some branches get better/worse pricing
        const branchPricingEntries = customerBranches.map((branch, bi) => ({
          branchId: branch._id,
          // First branch gets 3-5% discount, subsequent branches get 1-3% markup
          price: bi === 0
            ? Math.floor(clientBasePrice * (0.95 + Math.random() * 0.02))
            : Math.floor(clientBasePrice * (1.01 + Math.random() * 0.02))
        }));

        // Add bulk slabs for every 3rd product
        const bulkSlabEntries = pi % 3 === 0 ? [
          { minQty: 10, maxQty: 49, price: Math.floor(clientBasePrice * 0.95) },
          { minQty: 50, maxQty: 99, price: Math.floor(clientBasePrice * 0.90) },
          { minQty: 100, maxQty: null, price: Math.floor(clientBasePrice * 0.85) }
        ] : pi % 3 === 1 ? [
          { minQty: 25, maxQty: 99, price: Math.floor(clientBasePrice * 0.92) },
          { minQty: 100, maxQty: null, price: Math.floor(clientBasePrice * 0.87) }
        ] : [];

        await ClientRateCard.create({
          customerId: mainCustomer._id,
          productId: product._id,
          basePrice: clientBasePrice,
          unit: 'pcs',
          hsnCode: product.pricing.hsnCode,
          gstRate: product.pricing.gstRate,
          moq: pi % 4 === 0 ? 5 : pi % 4 === 1 ? 10 : pi % 4 === 2 ? 1 : 3,
          leadTimeDays: pi % 3 === 0 ? 5 : pi % 3 === 1 ? 7 : 10,
          validFrom: new Date(),
          validTo: clientRateCardValidTo,
          isActive: true,
          branchPricing: branchPricingEntries,
          bulkSlabs: bulkSlabEntries,
          notes: bulkSlabEntries.length > 0
            ? `Volume discounts available. MOQ applies per order.`
            : ''
        });
        clientRateCardCount++;
      }

      console.log(`  ✅ Created 20 client rate cards for ${mainCustomer.companyName} (${customerBranches.length} branch overrides each)`);
    }

    // Also create a few expired/inactive rate cards for demo
    const expiredValidTo = new Date();
    expiredValidTo.setDate(expiredValidTo.getDate() - 30); // expired 30 days ago
    const expiredValidFrom = new Date();
    expiredValidFrom.setFullYear(expiredValidFrom.getFullYear() - 1);

    for (let i = 0; i < 3; i++) {
      const mainCust = mainCustomers[i % mainCustomers.length];
      const prod = createdProducts[20 + i]; // products not already used
      if (mainCust && prod) {
        await ClientRateCard.create({
          customerId: mainCust._id,
          productId: prod._id,
          basePrice: Math.floor(prod.pricing.basePrice * 0.9),
          unit: 'pcs',
          hsnCode: prod.pricing.hsnCode,
          gstRate: prod.pricing.gstRate,
          moq: 1,
          leadTimeDays: 7,
          validFrom: expiredValidFrom,
          validTo: expiredValidTo,
          isActive: true,
          branchPricing: [],
          bulkSlabs: [],
          notes: 'Previous contract period - expired'
        });
        clientRateCardCount++;
      }
    }

    // Create 2 inactive rate cards
    for (let i = 0; i < 2; i++) {
      const mainCust = mainCustomers[i % mainCustomers.length];
      const prod = createdProducts[23 + i];
      if (mainCust && prod) {
        await ClientRateCard.create({
          customerId: mainCust._id,
          productId: prod._id,
          basePrice: Math.floor(prod.pricing.basePrice * 0.88),
          unit: 'pcs',
          hsnCode: prod.pricing.hsnCode,
          gstRate: prod.pricing.gstRate,
          moq: 1,
          leadTimeDays: 7,
          validFrom: new Date(),
          validTo: clientRateCardValidTo,
          isActive: false,
          branchPricing: [],
          bulkSlabs: [],
          notes: 'Deactivated - replaced by newer rate card'
        });
        clientRateCardCount++;
      }
    }

    console.log(`✅ Created ${clientRateCardCount} total client rate cards (${mainCustomers.length * 20} active + 3 expired + 2 inactive)`);

    console.log('\n✅ Database seeding completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   - Categories: ${createdCategories.length}`);
    console.log(`   - Products: ${createdProducts.length}`);
    console.log(`   - Companies: ${companies.length}`);
    console.log(`   - Total Customers (including branches): ${customers.length}`);
    console.log(`   - Users: ${users.length + 2} (all active)`);
    console.log(`   - TradeNXT Vendors: 2`);
    console.log(`   - BYV Vendors: 3 (TechCorp x2, Global Mfg x1)`);
    console.log(`   - Vendor Mappings: 5`);
    console.log(`   - Rate Cards: ${rateCardCount} (2 vendors × 5 clients × 10 products)`);
    console.log(`   - Rate Contracts: 4 (2 per vendor)`);
    console.log(`   - Client Rate Cards: ${clientRateCardCount}`);
    console.log('\n🔑 Login Credentials:');
    console.log('   Super Admin (dashboard): admin@tradenxt.com / Admin@123');
    console.log('');
    console.log('   TradeNXT Vendors (vendor portal):');
    console.log('     username: tradenxt-ven0001  password: password123');
    console.log('     username: tradenxt-ven0002  password: (pending — set from dashboard Vendor Configurations)');
    console.log('');
    console.log('   BYV Vendors (vendor portal):');
    console.log('     username: techcorp-ven0001  password: password123  (TechCorp Preferred Supplies)');
    console.log('     username: techcorp-ven0002  password: (pending — set from TechCorp web Vendor Configurations)');
    console.log('     username: global-ven0001    password: password123  (Global Mfg Exclusive Vendor)');
    console.log('');
    console.log('   Central Admins (web):');
    companies.forEach(company => {
      const domain = company.contactDetails.email.split('@')[1];
      console.log(`     ${company.companyName}: central1@${domain} / password123`);
    });
    console.log('   Branch Admins: branch1.br[code]@[domain] / password123');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

// Run seed
seedDatabase();
