const VendorMapping = require('../models/VendorMapping');
const Category = require('../models/Category');

/**
 * Auto-creates a VendorMapping for a newly onboarded vendor
 * with ALL active categories and allIndia service enabled.
 * No-op if mapping already exists.
 */
const createDefaultVendorMapping = async (vendorId, leadTimeDays = 7) => {
  const existing = await VendorMapping.findOne({ vendorId });
  if (existing) return existing;

  const allCategories = await Category.find({ isActive: true }).select('_id').lean();
  const categories = allCategories.map(c => ({ categoryId: c._id, isActive: true }));

  return VendorMapping.create({
    vendorId,
    categories,
    serviceableLocations: { allIndia: true },
    isActive: true,
    leadTimeDays,
  });
};

module.exports = { createDefaultVendorMapping };
