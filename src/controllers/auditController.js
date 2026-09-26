const { getAuditLogs } = require('../services/auditService');
const Customer = require('../models/Customer');

const getAuditLogsHandler = async (req, res) => {
  try {
    const {
      customerId, branchId, category, action,
      startDate, endDate, status, search,
      page = 1, limit = 50
    } = req.query;

    const result = await getAuditLogs({
      customerId: customerId || null,
      branchId:   branchId   || null,
      category:   category   || null,
      action:     action     || null,
      startDate:  startDate  || null,
      endDate:    endDate    || null,
      status:     status     || null,
      search:     search     || null,
      page:  parseInt(page,  10),
      limit: Math.min(parseInt(limit, 10) || 50, 10000) // hard cap at 10k
    });

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[AuditLog] getAuditLogs error:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

// Returns all clients (main_admin) + their branches for the filter dropdowns
const getAuditClients = async (req, res) => {
  try {
    const clients = await Customer.find({ customerType: 'main_admin', isActive: true })
      .select('_id companyName customerCode clientHandle')
      .sort({ companyName: 1 })
      .lean();

    const branches = await Customer.find({ customerType: 'branch', isActive: true })
      .select('_id companyName branchName branchCode parentCustomerId')
      .sort({ branchName: 1 })
      .lean();

    res.json({ success: true, clients, branches });
  } catch (err) {
    console.error('[AuditLog] getAuditClients error:', err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
};

module.exports = { getAuditLogsHandler, getAuditClients };
