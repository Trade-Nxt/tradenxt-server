require('dotenv').config();
const mongoose = require('mongoose');
const Vendor = require('../src/models/Vendor');
const User = require('../src/models/User');
const VendorMapping = require('../src/models/VendorMapping');
const Category = require('../src/models/Category');
const Product = require('../src/models/Product');
const VendorRateContract = require('../src/models/VendorRateContract');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
    console.log('✅ MongoDB connected');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

const seedVendors = async () => {
  try {
    console.log('🌱 Starting vendor seeding...\n');

    // Get some categories for mapping
    const categories = await Category.find().limit(5);
    const categoryIds = categories.map(c => c._id);

    // Demo Vendors Data
    const vendorsData = [
      {
        companyName: 'ABC Suppliers Pvt Ltd',
        gstin: '27AABCA1234B1Z5',
        pan: 'AABCA1234B',
        contactPerson: {
          name: 'Rajesh Kumar',
          email: 'vendor1@tradenxt.com',
          phone: '+91-9876543210',
          designation: 'Sales Manager'
        },
        address: {
          addressLine1: 'Plot No. 123, Industrial Area',
          addressLine2: 'Phase 2',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India'
        },
        bankDetails: {
          accountName: 'ABC Suppliers Pvt Ltd',
          accountNumber: '1234567890',
          ifscCode: 'HDFC0001234',
          bankName: 'HDFC Bank',
          branch: 'Mumbai Main'
        },
        categories: categoryIds.slice(0, 3),
        serviceableCities: ['Mumbai', 'Pune', 'Nashik', 'Thane'],
        serviceableStates: ['Maharashtra'],
        leadTimeDays: 5,
        paymentTerms: 'Net 30',
        status: 'active',
        isActive: true
      },
      {
        companyName: 'XYZ Trading Company',
        gstin: '07AABCX5678C1Z9',
        pan: 'AABCX5678C',
        contactPerson: {
          name: 'Priya Sharma',
          email: 'vendor2@tradenxt.com',
          phone: '+91-9876543211',
          designation: 'Business Head'
        },
        address: {
          addressLine1: 'Building 45, Sector 18',
          addressLine2: 'Udyog Vihar',
          city: 'Gurugram',
          state: 'Haryana',
          pincode: '122001',
          country: 'India'
        },
        bankDetails: {
          accountName: 'XYZ Trading Company',
          accountNumber: '9876543210',
          ifscCode: 'ICIC0001234',
          bankName: 'ICICI Bank',
          branch: 'Gurugram Cyber City'
        },
        categories: categoryIds.slice(1, 4),
        serviceableCities: ['Delhi', 'Gurugram', 'Noida', 'Faridabad'],
        serviceableStates: ['Delhi', 'Haryana', 'Uttar Pradesh'],
        leadTimeDays: 3,
        paymentTerms: 'Net 30',
        status: 'active',
        isActive: true
      },
      {
        companyName: 'PQR Enterprises',
        gstin: '29AABCP9012D1Z3',
        pan: 'AABCP9012D',
        contactPerson: {
          name: 'Amit Patel',
          email: 'vendor3@tradenxt.com',
          phone: '+91-9876543212',
          designation: 'Director'
        },
        address: {
          addressLine1: 'Shop No. 78, Commercial Complex',
          addressLine2: 'Whitefield',
          city: 'Bangalore',
          state: 'Karnataka',
          pincode: '560066',
          country: 'India'
        },
        bankDetails: {
          accountName: 'PQR Enterprises',
          accountNumber: '5555666677',
          ifscCode: 'SBIN0001234',
          bankName: 'State Bank of India',
          branch: 'Bangalore Whitefield'
        },
        categories: categoryIds.slice(2, 5),
        serviceableCities: ['Bangalore', 'Mysore', 'Mangalore'],
        serviceableStates: ['Karnataka'],
        leadTimeDays: 7,
        paymentTerms: 'Net 45',
        status: 'active',
        isActive: true
      }
    ];

    // Create vendors
    const createdVendors = [];
    for (const vendorData of vendorsData) {
      const vendor = new Vendor(vendorData);
      await vendor.save();
      createdVendors.push(vendor);
      console.log(`✅ Created vendor: ${vendor.companyName} (${vendor.vendorCode})`);
    }

    // Create vendor users
    const usersData = [
      {
        email: 'vendor1@tradenxt.com',
        password: 'Vendor@123',
        firstName: 'Rajesh',
        lastName: 'Kumar',
        phone: '+91-9876543210',
        role: 'vendor',
        vendorId: createdVendors[0]._id,
        isActive: true
      },
      {
        email: 'vendor2@tradenxt.com',
        password: 'Vendor@123',
        firstName: 'Priya',
        lastName: 'Sharma',
        phone: '+91-9876543211',
        role: 'vendor',
        vendorId: createdVendors[1]._id,
        isActive: true
      },
      {
        email: 'vendor3@tradenxt.com',
        password: 'Vendor@123',
        firstName: 'Amit',
        lastName: 'Patel',
        phone: '+91-9876543212',
        role: 'vendor',
        vendorId: createdVendors[2]._id,
        isActive: true
      }
    ];

    for (const userData of usersData) {
      // Check if user already exists
      const existingUser = await User.findOne({ email: userData.email });
      if (existingUser) {
        console.log(`⚠️  User already exists: ${userData.email}`);
        continue;
      }

      const user = new User(userData);
      await user.save();
      console.log(`✅ Created vendor user: ${userData.email}`);
    }

    // Create vendor mappings
    const mappingsData = [
      {
        vendorId: createdVendors[0]._id,
        categories: categoryIds.slice(0, 3).map(id => ({
          categoryId: id,
          priority: 8,
          isActive: true
        })),
        serviceableLocations: {
          cities: ['Mumbai', 'Pune', 'Nashik', 'Thane'],
          states: ['Maharashtra'],
          pincodes: [],
          allIndia: false
        },
        capacity: {
          maxOrdersPerDay: 50,
          maxOrderValuePerDay: 1000000,
          currentOrdersToday: 0,
          currentValueToday: 0
        },
        pricingTier: 'competitive',
        minimumOrderValue: 5000,
        leadTimeDays: 5,
        isActive: true
      },
      {
        vendorId: createdVendors[1]._id,
        categories: categoryIds.slice(1, 4).map(id => ({
          categoryId: id,
          priority: 9,
          isActive: true
        })),
        serviceableLocations: {
          cities: ['Delhi', 'Gurugram', 'Noida', 'Faridabad'],
          states: ['Delhi', 'Haryana', 'Uttar Pradesh'],
          pincodes: [],
          allIndia: false
        },
        capacity: {
          maxOrdersPerDay: 75,
          maxOrderValuePerDay: 1500000,
          currentOrdersToday: 0,
          currentValueToday: 0
        },
        pricingTier: 'competitive',
        minimumOrderValue: 3000,
        leadTimeDays: 3,
        isActive: true
      },
      {
        vendorId: createdVendors[2]._id,
        categories: categoryIds.slice(2, 5).map(id => ({
          categoryId: id,
          priority: 7,
          isActive: true
        })),
        serviceableLocations: {
          cities: ['Bangalore', 'Mysore', 'Mangalore'],
          states: ['Karnataka'],
          pincodes: [],
          allIndia: false
        },
        capacity: {
          maxOrdersPerDay: 40,
          maxOrderValuePerDay: 800000,
          currentOrdersToday: 0,
          currentValueToday: 0
        },
        pricingTier: 'standard',
        minimumOrderValue: 10000,
        leadTimeDays: 7,
        isActive: true
      }
    ];

    for (const mappingData of mappingsData) {
      const mapping = new VendorMapping(mappingData);
      await mapping.save();
      const vendor = createdVendors.find(v => v._id.equals(mappingData.vendorId));
      console.log(`✅ Created vendor mapping for: ${vendor.companyName}`);
    }

    // Seed Vendor Rate Contracts (2 per vendor)
    const products = await Product.find({ isActive: true }).limit(6);
    if (products.length >= 2) {
      const now = new Date();
      const sixMonthsLater = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
      const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

      const contractsData = createdVendors.flatMap((vendor, vi) => {
        const cities = vendorsData[vi].serviceableCities;
        const p1 = products[vi % products.length];
        const p2 = products[(vi + 1) % products.length];
        return [
          {
            vendorId: vendor._id,
            title: `${vendor.companyName} - Standard Rate Contract`,
            description: `Standard pricing contract for ${vendor.companyName}`,
            items: [p1, p2].map((p, i) => ({
              productId: p._id,
              lockedPrice: p.pricing.basePrice * (0.85 + i * 0.05),
              unit: p.inventory.unit,
              hsnCode: p.pricing.hsnCode,
              gstRate: p.pricing.gstRate,
              moq: p.inventory.minOrderQty,
              cityPricing: cities.slice(0, 2).map((city, ci) => ({
                city,
                state: vendorsData[vi].address.state,
                price: p.pricing.basePrice * (0.83 + ci * 0.03)
              }))
            })),
            validFrom: now,
            validTo: oneYearLater,
            paymentTerms: vendorsData[vi].paymentTerms,
            deliveryTerms: `Delivery within ${vendorsData[vi].leadTimeDays} business days`,
            defaultLeadTimeDays: vendorsData[vi].leadTimeDays,
            status: 'active'
          },
          {
            vendorId: vendor._id,
            title: `${vendor.companyName} - Bulk Rate Contract`,
            description: `Bulk/volume pricing contract for ${vendor.companyName}`,
            items: [p1, p2].map((p, i) => ({
              productId: p._id,
              lockedPrice: p.pricing.basePrice * (0.75 + i * 0.05),
              unit: p.inventory.unit,
              hsnCode: p.pricing.hsnCode,
              gstRate: p.pricing.gstRate,
              moq: p.inventory.minOrderQty * 10,
              cityPricing: cities.slice(0, 2).map((city, ci) => ({
                city,
                state: vendorsData[vi].address.state,
                price: p.pricing.basePrice * (0.73 + ci * 0.03)
              }))
            })),
            validFrom: now,
            validTo: sixMonthsLater,
            paymentTerms: 'Net 45',
            deliveryTerms: `Bulk delivery within ${vendorsData[vi].leadTimeDays + 2} business days`,
            defaultLeadTimeDays: vendorsData[vi].leadTimeDays + 2,
            status: 'active'
          }
        ];
      });

      for (const cData of contractsData) {
        const contract = new VendorRateContract(cData);
        await contract.save();
        const vendor = createdVendors.find(v => v._id.equals(cData.vendorId));
        console.log(`✅ Created rate contract: ${contract.contractNumber} - ${cData.title}`);
      }
    } else {
      console.log('⚠️  Not enough products found to seed rate contracts. Run product seeding first.');
    }

    console.log('\n✅ Vendor seeding completed successfully!\n');
    console.log('📋 Demo Vendor Login Credentials:\n');
    console.log('Vendor 1 (ABC Suppliers):');
    console.log('  Email: vendor1@tradenxt.com');
    console.log('  Password: Vendor@123\n');
    console.log('Vendor 2 (XYZ Trading):');
    console.log('  Email: vendor2@tradenxt.com');
    console.log('  Password: Vendor@123\n');
    console.log('Vendor 3 (PQR Enterprises):');
    console.log('  Email: vendor3@tradenxt.com');
    console.log('  Password: Vendor@123\n');

  } catch (error) {
    console.error('❌ Error seeding vendors:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
};

// Run the seeding
connectDB().then(() => {
  seedVendors();
});
