/**
 * Seed script — recreates the exact live data.
 * Run: node scripts/seedMyData.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt';
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');

const run = async () => {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');

  await Promise.all([User.deleteMany({}), Customer.deleteMany({})]);
  console.log('🗑️  Cleared existing data');

  // ── Customers ──────────────────────────────────────────────────────────────

  const mainCustomer = await Customer.create({
    companyName: "Pranshu's Test Company",
    customerType: 'main_admin',
    customerCode: 'CUST242017671',
    contactDetails: {
      primaryContact: 'Pranshu',
      email: 'work.pranshu1607@gmail.com',
      phone: '9912636237',
      alternatePhone: '9912378623'
    },
    billToAddress: {
      addressLine1: '101, Kalani Nagar',
      addressLine2: 'Near Kanchan Convent School',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452006',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '101, Kalani Nagar',
      addressLine2: 'Near Kanchan Convent School',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452006',
      country: 'India'
    },
    gstNumber: '23AQUPA5166F1Z5',
    panNumber: 'AQUPA5166F',
    addresses: {
      billing: {
        street: '101, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452006',
        country: 'India'
      },
      shipping: [{
        street: '101, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452006',
        isDefault: true
      }]
    },
    locations: [{
      name: "Pranshu's Test Company Headquarters",
      type: 'office',
      address: {
        street: '2011, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452034'
      },
      monthlyBudget: 0,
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

  const branchMumbai = await Customer.create({
    companyName: 'Mumbai',
    customerType: 'branch',
    customerCode: 'CUST809658310',
    branchCode: 'BR809658276',
    parentCustomerId: mainCustomer._id,
    mainAdminId: mainCustomer._id,
    contactDetails: {
      primaryContact: 'Akash',
      email: 'work.akash@gmail.com',
      phone: '9912636112',
      alternatePhone: '7790218937'
    },
    billToAddress: {
      addressLine1: '2011, Kalani Nagar',
      addressLine2: 'Royal palms',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400065',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '001, Kalani Nagar',
      addressLine2: 'Aarey Colony',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400165',
      country: 'India'
    },
    gstNumber: '27AQUPA5166F1Z5',
    panNumber: 'AQUPA51667D',
    addresses: {
      billing: {
        street: '2011, Kalani Nagar',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400065',
        country: 'India'
      },
      shipping: [{
        street: '001, Kalani Nagar',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400165',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Mumbai Branch',
      type: 'office',
      address: {
        street: '301, Kalani Nagar',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400065'
      },
      monthlyBudget: 0,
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

  const branchHyderabad = await Customer.create({
    companyName: 'Hyderabad',
    customerType: 'branch',
    customerCode: 'CUST133716022',
    branchCode: 'BR133716374',
    branchName: 'Hyderabad',
    parentCustomerId: mainCustomer._id,
    mainAdminId: mainCustomer._id,
    gstin: '36AQUPA5166F1Z5',
    gstStateCode: '36',
    gstTradeName: 'BranchGSTName',
    gstNumber: '36AQUPA5166F1Z5',
    panNumber: '',
    contactDetails: {
      primaryContact: 'Simran',
      email: 'simran@pranshu.com',
      phone: '7989273891',
      alternatePhone: ''
    },
    billToAddress: {
      addressLine1: '201, Kalani Nagar',
      addressLine2: 'Royal palms',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452034',
      country: 'India'
    },
    shipToAddress: {
      addressLine1: '201, Kalani Nagar',
      addressLine2: 'Royal palms',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452034',
      country: 'India'
    },
    addresses: {
      billing: {
        street: '201, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452034',
        country: 'India'
      },
      shipping: [{
        street: '201, Kalani Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452034',
        isDefault: true
      }]
    },
    locations: [{
      name: 'Hyderabad Branch',
      type: 'office',
      address: {
        street: '3001, Kalani Nagar',
        city: 'Hyderabad',
        state: 'Tamil Nadu',
        pincode: '448165'
      },
      monthlyBudget: 0,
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

  // ── Users ──────────────────────────────────────────────────────────────────

  await User.create([
    {
      email: 'admin@tradenxt.com',
      password: 'password123',
      firstName: 'Super',
      lastName: 'Admin',
      role: 'super_admin',
      userType: 'central_admin',
      isActive: true
    },
    {
      email: 'central@pranshu.com',
      password: 'password123',
      firstName: 'CentralHQ',
      lastName: 'Pranshu',
      phone: '7723413412',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: mainCustomer._id,
      isActive: true
    },
    {
      email: 'branch@pranshu.com',
      password: 'password123',
      firstName: 'BranchHQ',
      lastName: 'Pranshu',
      phone: '9182349080',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      isActive: true
    },
    {
      email: 'branch2@pranshu.com',
      password: 'password123',
      firstName: 'BranchHQ2',
      lastName: 'Pranshu',
      phone: '9902938409',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      isActive: true
    },
    {
      email: 'central1@pranshu.com',
      password: 'password123',
      firstName: 'Central1',
      lastName: 'Branch',
      phone: '8478456745',
      role: 'central_admin',
      userType: 'central_admin',
      customerId: mainCustomer._id,
      branchId: branchMumbai._id,
      isActive: true
    },
    {
      email: 'branch1@pranshu.com',
      password: 'password123',
      firstName: 'Branch1',
      lastName: 'Branch',
      phone: '8989348973',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branchMumbai._id,
      isActive: true
    },
    {
      email: 'branchweb@pranshu.com',
      password: 'password123',
      firstName: 'BranchWeb',
      lastName: 'User',
      phone: '9912378454',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branchMumbai._id,
      isActive: true
    },
    {
      email: 'centralhyd@pranshu.com',
      password: 'password123',
      firstName: 'CentralHYD',
      lastName: 'Web',
      phone: '9897821876',
      role: 'central_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branchHyderabad._id,
      isActive: true
    },
    {
      email: 'branchhyd@pranshu.com',
      password: 'password123',
      firstName: 'BranchHYD',
      lastName: 'Web',
      phone: '9908973483',
      role: 'branch_admin',
      userType: 'branch_admin',
      customerId: mainCustomer._id,
      branchId: branchHyderabad._id,
      isActive: true
    }
  ]);

  console.log('\n✅ Seed complete!\n');
  console.log(`  Customers: ${await Customer.countDocuments()} (1 main + 2 branches)`);
  console.log(`  Users: ${await User.countDocuments()}`);
  console.log('\n🔐 All passwords: password123');
  console.log('   Admin:        admin@tradenxt.com');
  console.log('   Central HQ:   central@pranshu.com');
  console.log('   Branch HQ:    branch@pranshu.com / branch2@pranshu.com');
  console.log('   Mumbai:       central1@pranshu.com / branch1@pranshu.com / branchweb@pranshu.com');
  console.log('   Hyderabad:    centralhyd@pranshu.com / branchhyd@pranshu.com\n');

  await mongoose.disconnect();
};

run().catch(e => { console.error('❌', e); process.exit(1); });
