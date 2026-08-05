const InvoiceSetting = require('../models/InvoiceSetting');
const { forceCloseOpenInvoices } = require('../services/autoInvoiceService');

// Get all invoice settings
exports.getAll = async (req, res) => {
  try {
    const { customerId } = req.query;
    const filter = {};
    if (customerId) filter.customerId = customerId;

    const settings = await InvoiceSetting.find(filter)
      .populate({
        path: 'customerId',
        select: 'companyName customerCode customerType branchName branchCode parentCustomerId',
        populate: { path: 'parentCustomerId', select: 'companyName' }
      })
      .sort({ createdAt: -1 });

    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Create or update a setting for a customer/branch
exports.upsert = async (req, res) => {
  try {
    const { customerId, paymentTerms } = req.body;
    if (!customerId || !paymentTerms) {
      return res.status(400).json({ success: false, error: 'customerId and paymentTerms are required' });
    }

    // If an existing setting is being changed, force-close any open invoices/cycles first
    const existing = await InvoiceSetting.findOne({ customerId });
    if (existing && existing.paymentTerms !== paymentTerms) {
      try {
        const result = await forceCloseOpenInvoices(customerId);
        console.log(`[InvoiceSetting] Force-closed ${result.invoicesClosed} invoice(s) and ${result.cyclesClosed} cycle(s) for customer ${customerId} due to setting change (${existing.paymentTerms} → ${paymentTerms})`);
      } catch (closeErr) {
        console.error('[InvoiceSetting] Force-close failed (non-fatal):', closeErr.message);
      }
    }

    const setting = await InvoiceSetting.findOneAndUpdate(
      { customerId },
      { customerId, paymentTerms, isActive: true },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const populated = await InvoiceSetting.findById(setting._id)
      .populate('customerId', 'companyName customerCode customerType branchName branchCode');

    res.json({ success: true, data: populated });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, error: 'Setting already exists for this client' });
    }
    res.status(500).json({ success: false, error: error.message });
  }
};

// Delete a setting
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    await InvoiceSetting.findByIdAndDelete(id);
    res.json({ success: true, message: 'Setting deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Customer-facing: returns live payment terms for the logged-in user's customer
exports.myTerms = async (req, res) => {
  try {
    const rawCustomerId = req.user.customerId;
    const customerId = rawCustomerId?._id ?? rawCustomerId;
    if (!customerId) return res.status(400).json({ success: false, error: 'No customer associated with this account' });

    // Branch users: look up by branchId first so they get their own terms (e.g. Net 15), not HQ's
    const rawBranchId = req.user.branchId;
    const branchId = rawBranchId?._id ?? rawBranchId;

    let setting = null;
    if (branchId) {
      setting = await InvoiceSetting.findOne({ customerId: branchId, isActive: true });
    }
    if (!setting) {
      setting = await InvoiceSetting.findOne({ customerId, isActive: true });
    }
    if (!setting) {
      const Customer = require('../models/Customer');
      const cust = await Customer.findById(customerId).select('customerType parentCustomerId mainAdminId');
      if (cust?.customerType === 'branch') {
        const parentId = cust.parentCustomerId || cust.mainAdminId;
        if (parentId) setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
      }
    }
    res.json({ success: true, data: setting });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Batch-check payment terms for multiple customers
exports.checkBatch = async (req, res) => {
  try {
    const { customerIds } = req.body;
    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return res.status(400).json({ success: false, error: 'customerIds array is required' });
    }
    const settings = await InvoiceSetting.find({ customerId: { $in: customerIds }, isActive: true })
      .select('customerId paymentTerms');
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// Lookup payment terms for a given customer (or its parent if branch has none)
exports.lookup = async (req, res) => {
  try {
    const { customerId } = req.query;
    if (!customerId) {
      return res.status(400).json({ success: false, error: 'customerId query param is required' });
    }
    let setting = await InvoiceSetting.findOne({ customerId, isActive: true });

    // If branch has no setting, fall back to parent
    if (!setting) {
      const Customer = require('../models/Customer');
      const cust = await Customer.findById(customerId).select('customerType parentCustomerId mainAdminId');
      if (cust?.customerType === 'branch') {
        const parentId = cust.parentCustomerId || cust.mainAdminId;
        if (parentId) {
          setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
        }
      }
    }

    res.json({ success: true, data: setting });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
