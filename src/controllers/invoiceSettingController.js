const InvoiceSetting = require('../models/InvoiceSetting');
const Vendor = require('../models/Vendor');

// Get all invoice settings
exports.getAll = async (req, res) => {
  try {
    const { customerId } = req.query;
    const filter = {};
    if (customerId) filter.customerId = customerId;

    const settings = await InvoiceSetting.find(filter)
      .populate('customerId', 'companyName customerCode settings')
      .populate('vendorId', 'companyName vendorCode ownerType ownerClientId')
      .sort({ createdAt: -1 });

    // Mark BYV-managed settings (where the client has byvEnabled and the vendor is client-owned)
    const data = settings.map(s => {
      const obj = s.toObject();
      obj.isBYVManaged = !!(s.customerId?.settings?.byvEnabled && s.vendorId?.ownerType === 'client');
      return obj;
    });

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Get vendors linked to a customer (owned by that client)
exports.getVendorsForCustomer = async (req, res) => {
  try {
    const { customerId } = req.params;
    const vendors = await Vendor.find({
      ownerClientId: customerId,
      isActive: true
    }).select('companyName vendorCode _id');

    res.json({ success: true, data: vendors });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Create or update a setting
exports.upsert = async (req, res) => {
  try {
    const { customerId, vendorId, paymentTerms } = req.body;
    if (!customerId || !vendorId || !paymentTerms) {
      return res.status(400).json({ success: false, error: 'customerId, vendorId, and paymentTerms are required' });
    }

    const setting = await InvoiceSetting.findOneAndUpdate(
      { customerId, vendorId },
      { customerId, vendorId, paymentTerms, isActive: true },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Sync vendor's paymentTerms field
    const reverseMap = { 'Immediate': 'immediate', 'Net 15': 'net_15', 'Net 30': 'net_30', 'Net 45': 'net_45', 'Net 60': 'net_60' };
    const vendorTerms = reverseMap[paymentTerms] || 'net_30';
    await Vendor.findByIdAndUpdate(vendorId, { paymentTerms: vendorTerms, creditDays: paymentTerms === 'Immediate' ? 0 : parseInt(paymentTerms.split(' ')[1]) || 30 });

    const populated = await InvoiceSetting.findById(setting._id)
      .populate('customerId', 'companyName customerCode')
      .populate('vendorId', 'companyName vendorCode');

    res.json({ success: true, data: populated });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, error: 'Setting already exists for this client-vendor pair' });
    }
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete a setting
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    const setting = await InvoiceSetting.findById(id);
    if (setting) {
      await Vendor.findByIdAndUpdate(setting.vendorId, { paymentTerms: 'not_decided', creditDays: 0 });
    }
    await InvoiceSetting.findByIdAndDelete(id);
    res.json({ success: true, message: 'Setting deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Lookup payment terms for a given customer+vendor pair (used during invoice generation)
exports.lookup = async (req, res) => {
  try {
    const { customerId, vendorId } = req.query;
    const setting = await InvoiceSetting.findOne({ customerId, vendorId, isActive: true });
    res.json({ success: true, data: setting });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Batch check: which vendor IDs have invoice settings configured
exports.checkBatch = async (req, res) => {
  try {
    const { vendorIds } = req.body;
    if (!Array.isArray(vendorIds)) return res.status(400).json({ success: false, error: 'vendorIds must be an array' });
    const settings = await InvoiceSetting.find({ vendorId: { $in: vendorIds }, isActive: true }).select('vendorId');
    const configuredSet = new Set(settings.map(s => s.vendorId.toString()));
    const result = {};
    vendorIds.forEach(id => { result[id] = configuredSet.has(id); });
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
