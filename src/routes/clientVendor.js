const express = require('express');
const { authenticate, authorize, requireBYVEnabled, blockBranchAdmin } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  onboardVendor,
  listMyVendors,
  getApprovalQueue,
  approveRequest,
  rejectRequest,
  setVendorPassword,
  getVendorCredentials,
  getOnboardingRequests,
  getOnboardingRequest,
  approveOnboardingRequest,
  rejectOnboardingRequest,
} = require('../controllers/clientVendorController');

const router = express.Router();

// All BYV routes: must be authenticated + BYV enabled (live DB check) + not branch admin
router.use(authenticate);
router.use(authorize([USER_ROLES.CENTRAL_ADMIN]));
router.use(requireBYVEnabled);
router.use(blockBranchAdmin);

router.post('/onboard', onboardVendor);
router.get('/list', listMyVendors);
router.get('/approval-queue', getApprovalQueue);
router.get('/onboarding-requests', getOnboardingRequests);
router.get('/onboarding-requests/:id', getOnboardingRequest);
router.post('/onboarding-requests/:id/approve', approveOnboardingRequest);
router.post('/onboarding-requests/:id/reject', rejectOnboardingRequest);
router.get('/vendor/:id', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found' });
    res.json({ success: true, data: vendor });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});
router.post('/approve/:id', approveRequest);
router.post('/reject/:id', rejectRequest);
router.get('/:id/credentials', getVendorCredentials);
router.post('/:id/set-password', setVendorPassword);

// Update vendor — scoped to ownerClientId
router.put('/:id', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });
    const { companyName, contactDetails, addresses, settings } = req.body;
    if (companyName) vendor.companyName = companyName;
    if (contactDetails) {
      vendor.contactPerson = { name: contactDetails.primaryContact || '', email: contactDetails.email || '', phone: contactDetails.phone || '' };
      vendor.secondaryContact = { phone: contactDetails.alternatePhone || '' };
    }
    if (addresses?.registered) {
      vendor.address = { addressLine1: addresses.registered.street || '', city: addresses.registered.city || '', state: addresses.registered.state || '', pincode: addresses.registered.pincode || '', country: addresses.registered.country || 'India' };
    }
    if (addresses?.warehouse) {
      vendor.warehouseAddress = { addressLine1: addresses.warehouse.street || '', city: addresses.warehouse.city || '', state: addresses.warehouse.state || '', pincode: addresses.warehouse.pincode || '', country: addresses.warehouse.country || 'India' };
    }
    if (settings) {
      if (settings.isActive !== undefined) vendor.isActive = settings.isActive;
      if (settings.portalAccess !== undefined) vendor.portalAccess = settings.portalAccess;
      if (settings.paymentTerms) vendor.paymentTerms = settings.paymentTerms;
    }
    if (req.body.gstNumber !== undefined) vendor.gstin = req.body.gstNumber || undefined;
    if (req.body.panNumber !== undefined) vendor.pan = req.body.panNumber || undefined;
    await vendor.save();
    res.json({ success: true, data: vendor });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Delete vendor — scoped to ownerClientId
router.delete('/:id', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const User = require('../models/User');
    const VendorMapping = require('../models/VendorMapping');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });
    await Vendor.deleteOne({ _id: vendor._id });
    await User.deleteMany({ vendorId: vendor._id, userType: 'vendor' });
    await VendorMapping.deleteMany({ vendorId: vendor._id });
    res.json({ success: true, message: 'Vendor deleted successfully' });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Vendor mapping — get
router.get('/:id/mapping', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const VendorMapping = require('../models/VendorMapping');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });
    const mapping = await VendorMapping.findOne({ vendorId: req.params.id })
      .populate('categories.categoryId', 'level1MainCategory level2SubCategory level3ProductType');
    if (!mapping) return res.status(404).json({ success: false, error: 'Vendor mapping not found' });
    res.json({ success: true, data: mapping });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Vendor mapping — update
router.put('/:id/mapping', async (req, res) => {
  try {
    const Vendor = require('../models/Vendor');
    const VendorMapping = require('../models/VendorMapping');
    const vendor = await Vendor.findOne({ _id: req.params.id, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or access denied' });
    const { categories, serviceableLocations, capacity, leadTimeDays, minimumOrderValue, pricingTier, isActive } = req.body;
    let mapping = await VendorMapping.findOne({ vendorId: req.params.id });
    if (!mapping) mapping = new VendorMapping({ vendorId: req.params.id });
    if (categories !== undefined) mapping.categories = categories;
    if (serviceableLocations !== undefined) mapping.serviceableLocations = serviceableLocations;
    if (capacity !== undefined) {
      mapping.capacity.maxOrdersPerDay = capacity.maxOrdersPerDay ?? mapping.capacity.maxOrdersPerDay;
      mapping.capacity.maxOrderValuePerDay = capacity.maxOrderValuePerDay ?? mapping.capacity.maxOrderValuePerDay;
    }
    if (leadTimeDays !== undefined) mapping.leadTimeDays = leadTimeDays;
    if (minimumOrderValue !== undefined) mapping.minimumOrderValue = minimumOrderValue;
    if (pricingTier !== undefined) mapping.pricingTier = pricingTier;
    if (isActive !== undefined) mapping.isActive = isActive;
    await mapping.save();
    res.json({ success: true, data: mapping });
  } catch (e) {
    res.status(400).json({ success: false, error: e.message });
  }
});

// Invoice Settings — central admin manages for their vendors
router.get('/invoice-settings', async (req, res) => {
  try {
    const InvoiceSetting = require('../models/InvoiceSetting');
    const settings = await InvoiceSetting.find({ customerId: req.byvCustomerId })
      .populate('vendorId', 'companyName vendorCode')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: settings });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.post('/invoice-settings', async (req, res) => {
  try {
    const InvoiceSetting = require('../models/InvoiceSetting');
    const Vendor = require('../models/Vendor');
    const { vendorId, paymentTerms } = req.body;
    if (!vendorId || !paymentTerms) return res.status(400).json({ success: false, error: 'vendorId and paymentTerms are required' });
    const validTerms = ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60'];
    if (!validTerms.includes(paymentTerms)) return res.status(400).json({ success: false, error: 'Invalid paymentTerms' });
    // Verify vendor belongs to this client
    const vendor = await Vendor.findOne({ _id: vendorId, ownerClientId: req.byvCustomerId });
    if (!vendor) return res.status(404).json({ success: false, error: 'Vendor not found or not owned by you' });
    const setting = await InvoiceSetting.findOneAndUpdate(
      { customerId: req.byvCustomerId, vendorId },
      { customerId: req.byvCustomerId, vendorId, paymentTerms, isActive: true },
      { upsert: true, new: true }
    );
    // Sync vendor paymentTerms
    const reverseMap = { 'Immediate': 'immediate', 'Net 15': 'net_15', 'Net 30': 'net_30', 'Net 45': 'net_45', 'Net 60': 'net_60' };
    await Vendor.findByIdAndUpdate(vendorId, { paymentTerms: reverseMap[paymentTerms] || 'net_30', creditDays: paymentTerms === 'Immediate' ? 0 : parseInt(paymentTerms.split(' ')[1]) || 30 });
    const populated = await InvoiceSetting.findById(setting._id).populate('vendorId', 'companyName vendorCode');
    res.json({ success: true, data: populated });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.delete('/invoice-settings/:id', async (req, res) => {
  try {
    const InvoiceSetting = require('../models/InvoiceSetting');
    const setting = await InvoiceSetting.findOne({ _id: req.params.id, customerId: req.byvCustomerId });
    if (!setting) return res.status(404).json({ success: false, error: 'Setting not found' });
    await InvoiceSetting.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Setting deleted' });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

module.exports = router;
