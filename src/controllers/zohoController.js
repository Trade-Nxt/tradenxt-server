const ZohoSyncLog = require('../models/ZohoSyncLog');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');
const Invoice = require('../models/Invoice');
const { runZohoNightlySync } = require('../jobs/zohoSyncJob');

// GET /api/v1/zoho/sync-logs
exports.getSyncLogs = async (req, res) => {
  try {
    const { entityType, status, page = 1, limit = 20, search } = req.query;

    const filter = {};
    if (entityType) filter.entityType = entityType;
    if (status) filter.status = status;
    if (search) filter.entityRef = { $regex: search, $options: 'i' };

    const logs = await ZohoSyncLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ZohoSyncLog.countDocuments(filter);

    res.json({
      success: true,
      data: logs,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// GET /api/v1/zoho/stats
exports.getSyncStats = async (req, res) => {
  try {
    const [statusCounts, entityCounts, pendingCounts] = await Promise.all([
      ZohoSyncLog.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      ZohoSyncLog.aggregate([{ $group: { _id: { entityType: '$entityType', status: '$status' }, count: { $sum: 1 } } }]),
      Promise.all([
        Customer.countDocuments({ zohoSyncStatus: 'pending', customerType: 'main_admin' }),
        Vendor.countDocuments({ zohoSyncStatus: 'pending' }),
        Invoice.countDocuments({ zohoSyncStatus: 'pending', isVendorInvoice: { $ne: true }, invoiceType: 'consolidated' }),
        Invoice.countDocuments({ zohoSyncStatus: 'pending', isVendorInvoice: true, 'threeWayMatch.status': 'approved' })
      ])
    ]);

    const byStatus = {};
    statusCounts.forEach(s => { byStatus[s._id] = s.count; });

    const byEntity = {};
    entityCounts.forEach(e => {
      if (!byEntity[e._id.entityType]) byEntity[e._id.entityType] = {};
      byEntity[e._id.entityType][e._id.status] = e.count;
    });

    res.json({
      success: true,
      data: {
        byStatus,
        byEntity,
        pendingInQueue: {
          customers: pendingCounts[0],
          vendors: pendingCounts[1],
          clientInvoices: pendingCounts[2],
          vendorBills: pendingCounts[3],
          total: pendingCounts.reduce((a, b) => a + b, 0)
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// POST /api/v1/zoho/trigger-sync
exports.triggerManualSync = async (req, res) => {
  try {
    res.json({ success: true, message: 'Zoho sync triggered. Check sync logs for results.' });
    await runZohoNightlySync();
  } catch (error) {
    console.error('[ZohoSync] Manual trigger failed:', error.message);
  }
};

// GET /api/v1/zoho/sync-logs/:id
exports.getSyncLogById = async (req, res) => {
  try {
    const log = await ZohoSyncLog.findById(req.params.id);
    if (!log) return res.status(404).json({ success: false, error: 'Log not found' });
    res.json({ success: true, data: log });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
