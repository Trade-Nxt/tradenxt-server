const User = require('../models/User');
const Vendor = require('../models/Vendor');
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
    const existingVendor = await User.findOne({ email: 'vendor1@tradenext.com' });
    if (!existingVendor) {
      let vendor = await Vendor.findOne({ gstin: '29AABCT1234F1ZP' });
      if (!vendor) {
        vendor = await Vendor.create({
          companyName: 'TradeNXT Supplies Pvt Ltd',
          gstin: '29AABCT1234F1ZP',
          pan: 'AABCT1234F',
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
          status: 'active',
          isActive: true
        });
      }

      await User.create({
        firstName: 'TradeNXT',
        lastName: 'Vendor',
        email: 'vendor1@tradenext.com',
        password: 'Vendor@123',
        role: 'vendor',
        userType: 'vendor',
        vendorId: vendor._id,
        isActive: true
      });
      console.log('\u2705 Default vendor user created: vendor1@tradenext.com / Vendor@123');
    }
  } catch (error) {
    logger.error('Error creating default users:', error);
    console.error('\u274c Error creating default users:', error.message);
  }
};

module.exports = { seedDefaultAdmin };
