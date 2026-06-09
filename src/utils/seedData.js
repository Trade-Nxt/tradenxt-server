const User = require('../models/User');
const Vendor = require('../models/Vendor');
const VendorMapping = require('../models/VendorMapping');
const { logger } = require('../middleware/errorHandler');

const seedDefaultAdmin = async () => {
  try {
    // Seed super admin
    const existingAdmin = await User.findOne({ email: 'admin@tradenxt.com' });
    if (!existingAdmin) {
      await User.create({
        firstName: 'TradeNXT',
        lastName: 'Admin',
        email: 'admin@tradenxt.com',
        password: 'admin123',
        role: 'super_admin',
        userType: 'central_admin',
        canApproveOrders: true,
        canCreateBranches: true,
        isActive: true
      });
      console.log('\u2705 Default admin user created: admin@tradenxt.com / admin123');
    }

    // Seed default vendor user
    const existingVendor = await User.findOne({ email: 'vendor1@tradenxt.com' });
    if (!existingVendor) {
      let vendor = await Vendor.findOne({ gstin: '29AABCT1234F1ZP' });
      if (!vendor) {
        vendor = await Vendor.create({
          companyName: 'TradeNXT Supplies Pvt Ltd',
          gstin: '29AABCT1234F1ZP',
          pan: 'AABCT1234F',
          contactPerson: {
            name: 'TradeNXT Vendor',
            email: 'vendor1@tradenxt.com',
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
          status: 'active',
          isActive: true,
          portalAccess: true
        });
      } else {
        await Vendor.findByIdAndUpdate(vendor._id, { portalAccess: true });
      }

      await User.create({
        firstName: 'TradeNXT',
        lastName: 'Vendor',
        email: 'vendor1@tradenxt.com',
        password: 'Vendor@123',
        role: 'vendor',
        userType: 'vendor',
        vendorId: vendor._id,
        isActive: true
      });
      console.log('\u2705 Default vendor user created: vendor1@tradenxt.com / Vendor@123');
    }

    // Ensure VendorMapping exists for vendor1
    const vendor1 = await Vendor.findOne({ gstin: '29AABCT1234F1ZP' });
    if (vendor1) {
      const existingMapping1 = await VendorMapping.findOne({ vendorId: vendor1._id });
      if (!existingMapping1) {
        await VendorMapping.create({ vendorId: vendor1._id, serviceableLocations: { allIndia: true }, isActive: true });
        console.log('\u2705 VendorMapping created for vendor1');
      }
    }

    // Seed Sharma Suppliers vendor
    const existingSharma = await User.findOne({ email: 'vendor2@tradenxt.com' });
    if (!existingSharma) {
      let sharmaVendor = await Vendor.findOne({ gstin: '27AABCS5678G1ZQ' });
      if (!sharmaVendor) {
        sharmaVendor = await Vendor.create({
          companyName: 'Sharma Suppliers',
          gstin: '27AABCS5678G1ZQ',
          pan: 'AABCS5678G',
          contactPerson: {
            name: 'Sharma Suppliers',
            email: 'vendor2@tradenxt.com',
            phone: '+91-9876500002',
            designation: 'Owner'
          },
          address: {
            addressLine1: '45 Industrial Area',
            city: 'Delhi',
            state: 'Delhi',
            pincode: '110001',
            country: 'India'
          },
          bankDetails: {
            accountName: 'Sharma Suppliers',
            accountNumber: '9876543210',
            ifscCode: 'HDFC0001234',
            bankName: 'HDFC Bank',
            branch: 'Delhi Main'
          },
          serviceableCities: ['Delhi', 'Noida', 'Gurugram', 'Faridabad'],
          serviceableStates: ['Delhi', 'Haryana', 'Uttar Pradesh'],
          status: 'active',
          isActive: true,
          portalAccess: true
        });
      } else {
        await Vendor.findByIdAndUpdate(sharmaVendor._id, { portalAccess: true });
      }

      await User.create({
        firstName: 'Sharma',
        lastName: 'Suppliers',
        email: 'vendor2@tradenxt.com',
        password: 'Vendor@123',
        role: 'vendor',
        userType: 'vendor',
        vendorId: sharmaVendor._id,
        isActive: true
      });
      console.log('\u2705 Default vendor user created: vendor2@tradenxt.com / Vendor@123');
    }

    // Ensure VendorMapping exists for vendor2
    const vendor2 = await Vendor.findOne({ gstin: '27AABCS5678G1ZQ' });
    if (vendor2) {
      const existingMapping2 = await VendorMapping.findOne({ vendorId: vendor2._id });
      if (!existingMapping2) {
        await VendorMapping.create({ vendorId: vendor2._id, serviceableLocations: { allIndia: true }, isActive: true });
        console.log('\u2705 VendorMapping created for vendor2');
      }
    }
  } catch (error) {
    logger.error('Error creating default users:', error);
    console.error('\u274c Error creating default users:', error.message);
  }
};

module.exports = { seedDefaultAdmin };
