const { getAuditLogs } = require('../services/auditService');
const Customer = require('../models/Customer');
const TestUser = require('../models/TestUser');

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

// Web portal: central_admin sees their own company's logs (scoped by customerId from token)
const getMyAuditLogsHandler = async (req, res) => {
  try {
    const rawCustomerId = req.user.customerId;
    const customerId = rawCustomerId?._id ?? rawCustomerId;
    if (!customerId) return res.status(403).json({ error: 'No customer associated with this account.' });

    const {
      branchId, category, action,
      startDate, endDate, status, search,
      page = 1, limit = 50
    } = req.query;

    // Branch-level central admin: scope to their branch only
    const scopedBranchId = req.user.branchId
      ? (req.user.branchId._id ?? req.user.branchId).toString()
      : (branchId || null);

    const testUserIds = await TestUser.find({ customerId: customerId.toString() })
      .select('_id').lean().then(docs => docs.map(d => d._id.toString()));

    const result = await getAuditLogs({
      customerId:       customerId.toString(),
      branchId:         scopedBranchId || null,
      category:         category   || null,
      action:           action     || null,
      startDate:        startDate  || null,
      endDate:          endDate    || null,
      status:           status     || null,
      search:           search     || null,
      excludeActorIds:  testUserIds,
      excludeActorRoles: ['super_admin'],
      page:  parseInt(page,  10),
      limit: Math.min(parseInt(limit, 10) || 50, 10000)
    });

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[AuditLog] getMyAuditLogs error:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

// Web portal: returns branches under the HQ central admin's company for filter dropdown
const getMyBranchesHandler = async (req, res) => {
  try {
    const rawCustomerId = req.user.customerId;
    const customerId = rawCustomerId?._id ?? rawCustomerId;
    if (!customerId) return res.status(403).json({ error: 'No customer associated with this account.' });

    const branches = await Customer.find({ parentCustomerId: customerId, customerType: 'branch', isActive: true })
      .select('_id companyName branchName branchCode')
      .sort({ branchName: 1 })
      .lean();

    res.json({ success: true, branches });
  } catch (err) {
    console.error('[AuditLog] getMyBranches error:', err);
    res.status(500).json({ error: 'Failed to fetch branches' });
  }
};

module.exports = { getAuditLogsHandler, getAuditClients, getMyAuditLogsHandler, getMyBranchesHandler };
