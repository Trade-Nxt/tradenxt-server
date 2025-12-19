require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('../src/models/Customer');
const User = require('../src/models/User');
const Budget = require('../src/models/Budget');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt_dev');
    console.log('MongoDB Connected for seeding...');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const seedBranchData = async () => {
  try {
    console.log('Starting branch data seeding...\n');

    // Find or create a main customer
    let mainCustomer = await Customer.findOne({ customerType: 'main_admin' });
    
    if (!mainCustomer) {
      console.log('Creating main customer...');
      mainCustomer = await Customer.create({
        companyName: 'Acme Corporation',
        customerType: 'main_admin',
        contactDetails: {
          primaryContact: 'John Doe',
          email: 'john@acmecorp.com',
          phone: '9876543210'
        },
        addresses: {
          billing: {
            street: '123 Main Street',
            city: 'Mumbai',
            state: 'Maharashtra',
            pincode: '400001',
            country: 'India'
          }
        },
        isActive: true
      });
      console.log(`   ✓ Created main customer: ${mainCustomer.companyName}\n`);
    } else {
      console.log(`   ✓ Using existing main customer: ${mainCustomer.companyName}\n`);
    }

    // Create main admin user
    let mainAdminUser = await User.findOne({ 
      customerId: mainCustomer._id, 
      userType: 'main_admin' 
    });

    if (!mainAdminUser) {
      console.log('Creating main admin user...');
      mainAdminUser = await User.create({
        email: 'admin@acmecorp.com',
        password: 'Admin123!',
        firstName: 'John',
        lastName: 'Doe',
        phone: '9876543210',
        role: 'customer_admin',
        userType: 'main_admin',
        customerId: mainCustomer._id,
        branchId: null,
        canApproveOrders: true,
        canCreateBranches: true,
        isActive: true
      });
      console.log(`   ✓ Created main admin: ${mainAdminUser.email} / Admin123!\n`);
    } else {
      console.log(`   ✓ Using existing main admin: ${mainAdminUser.email}\n`);
    }

    // Create branches
    console.log('Creating branches...');
    const branches = [];
    
    const branchData = [
      {
        branchName: 'Mumbai Branch',
        contactDetails: {
          primaryContact: 'Raj Kumar',
          email: 'raj@acmecorp-mumbai.com',
          phone: '9876543211'
        },
        addresses: {
          billing: {
            street: '456 Branch Road',
            city: 'Mumbai',
            state: 'Maharashtra',
            pincode: '400002',
            country: 'India'
          }
        },
        budget: 500000
      },
      {
        branchName: 'Delhi Branch',
        contactDetails: {
          primaryContact: 'Priya Sharma',
          email: 'priya@acmecorp-delhi.com',
          phone: '9876543212'
        },
        addresses: {
          billing: {
            street: '789 Capital Street',
            city: 'New Delhi',
            state: 'Delhi',
            pincode: '110001',
            country: 'India'
          }
        },
        budget: 750000
      },
      {
        branchName: 'Bangalore Branch',
        contactDetails: {
          primaryContact: 'Amit Patel',
          email: 'amit@acmecorp-bangalore.com',
          phone: '9876543213'
        },
        addresses: {
          billing: {
            street: '321 Tech Park',
            city: 'Bangalore',
            state: 'Karnataka',
            pincode: '560001',
            country: 'India'
          }
        },
        budget: 600000
      }
    ];

    for (const data of branchData) {
      // Check if branch already exists
      const existingBranch = await Customer.findOne({
        branchName: data.branchName,
        parentCustomerId: mainCustomer._id
      });

      if (existingBranch) {
        console.log(`   ⊙ Branch already exists: ${data.branchName}`);
        branches.push(existingBranch);
        continue;
      }

      const branch = await Customer.create({
        companyName: data.branchName,
        branchName: data.branchName,
        customerType: 'branch',
        parentCustomerId: mainCustomer._id,
        mainAdminId: mainCustomer._id,
        contactDetails: data.contactDetails,
        addresses: data.addresses,
        isActive: true
      });

      branches.push(branch);
      console.log(`   ✓ Created branch: ${branch.branchName} (${branch.branchCode})`);

      // Create budget for branch
      const budget = await Budget.create({
        customerId: mainCustomer._id,
        branchId: branch._id,
        budgetType: 'branch',
        allocatedAmount: data.budget,
        usedAmount: 0,
        period: 'monthly',
        startDate: new Date(),
        endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        allocatedBy: mainAdminUser._id,
        isActive: true,
        metadata: {
          notes: `Initial budget allocation for ${branch.branchName}`
        }
      });
      console.log(`   ✓ Allocated budget: ₹${data.budget.toLocaleString()}`);

      // Create branch user
      const branchUser = await User.create({
        email: data.contactDetails.email,
        password: 'Branch123!',
        firstName: data.contactDetails.primaryContact.split(' ')[0],
        lastName: data.contactDetails.primaryContact.split(' ')[1] || 'User',
        phone: data.contactDetails.phone,
        role: 'customer',
        userType: 'branch_user',
        customerId: mainCustomer._id,
        branchId: branch._id,
        canApproveOrders: false,
        canCreateBranches: false,
        isActive: true
      });
      console.log(`   ✓ Created branch user: ${branchUser.email} / Branch123!\n`);
    }

    console.log('✅ Branch data seeding completed successfully!\n');
    
    // Display summary
    console.log('📊 Summary:');
    console.log(`   Main Customer: ${mainCustomer.companyName} (${mainCustomer.customerCode})`);
    console.log(`   Main Admin: ${mainAdminUser.email} / Admin123!`);
    console.log(`   Branches Created: ${branches.length}`);
    branches.forEach(b => {
      console.log(`      - ${b.branchName} (${b.branchCode})`);
    });
    console.log('\n🔑 Login Credentials:');
    console.log('   Main Admin:');
    console.log(`      Email: ${mainAdminUser.email}`);
    console.log(`      Password: Admin123!`);
    console.log('   Branch Users:');
    branchData.forEach(b => {
      console.log(`      ${b.branchName}: ${b.contactDetails.email} / Branch123!`);
    });

  } catch (error) {
    console.error('❌ Seeding error:', error);
  } finally {
    mongoose.connection.close();
  }
};

connectDB().then(() => {
  seedBranchData();
});
