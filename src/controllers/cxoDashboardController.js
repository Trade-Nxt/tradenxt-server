const Customer = require('../models/Customer');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Budget = require('../models/Budget');
const ClientPayment = require('../models/ClientPayment');
const EscrowWallet = require('../models/EscrowWallet');

/**
 * GET /api/v1/cxo-dashboard/:customerId
 *
 * Returns a single hierarchical payload for the CXO client dashboard:
 *   company        — main_admin Customer details
 *   companyStats   — aggregated order/spend/budget/payment stats across all branches
 *   branches[]     — each branch with its own stats
 *
 * No JWT required — access is gated by the customerId returned from /auth/cxo-login.
 * The customerId must belong to a main_admin customer (not a branch).
 */
const getCXODashboard = async (req, res) => {
  try {
    const { customerId } = req.params;

    // ── 1. Fetch the main_admin customer ──────────────────────────────────────
    const company = await Customer.findOne({
      _id: customerId,
      customerType: 'main_admin',
      isActive: true,
    }).select(
      'companyName clientHandle logoUrl contactDetails billToAddress gstin panNumber settings createdAt'
    );

    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }

    // ── 2. Fetch all active branches ──────────────────────────────────────────
    const branches = await Customer.find({
      parentCustomerId: customerId,
      customerType: 'branch',
      isActive: true,
    }).select(
      'companyName branchName branchCode billToAddress shipToAddress gstin contactDetails createdAt'
    ).lean();

    const branchIds = branches.map(b => b._id);
    const allCustomerIds = [company._id, ...branchIds];

    // ── 3. Date range filter from query params ────────────────────────────────
    const { from, to } = req.query;
    const dateFilter = {};
    if (from) dateFilter.$gte = new Date(from);
    if (to)   dateFilter.$lte = new Date(to);
    const hasDateFilter = from || to;

    // ── 3. Parallel fetch of all raw data ─────────────────────────────────────
    const [orders, invoices, budgets, payments, wallets] = await Promise.all([
      // Orders: all orders placed under this company (direct + branch)
      Order.find({
        $or: [
          { customerId: company._id },
          { branchId: { $in: branchIds } },
        ],
        status: { $nin: ['draft'] },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      }).select(
        'customerId branchId status approvalStatus orderType totals items createdAt updatedAt'
      ).lean(),

      // Invoices: client-facing invoices (not vendor invoices)
      Invoice.find({
        customerId: company._id,
        isVendorInvoice: { $ne: true },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      }).select(
        'branchId status totals invoiceDate dueDate paidAt paymentTerms createdAt'
      ).lean(),

      // Budgets: all active budgets for company + branches
      Budget.find({
        customerId: company._id,
        isActive: true,
      }).select(
        'branchId budgetType allocatedAmount usedAmount availableAmount period startDate endDate'
      ).lean(),

      // Payments: client payments
      ClientPayment.find({
        customerId: company._id,
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      }).select(
        'branchId status totalDue vendorPrice marginApplied tradeNxtPrice gstAmount dueDate paidAt createdAt'
      ).lean(),

      // Wallets: per-branch escrow wallets
      EscrowWallet.find({
        ownerId: company._id,
        ownerType: 'client',
        isActive: true,
      }).select('branchId balance holdAmount').lean(),
    ]);

    // ── 3b. Build productId → category name map ────────────────────────────────
    const Product = require('../models/Product');
    const Category = require('../models/Category');
    const allProductIds = [...new Set(orders.flatMap(o => (o.items || []).map(i => i.productId?.toString()).filter(Boolean)))];
    const products = await Product.find({ _id: { $in: allProductIds } }).select('_id categoryId').lean();
    const categoryIds = [...new Set(products.map(p => p.categoryId?.toString()).filter(Boolean))];
    const categories = await Category.find({ _id: { $in: categoryIds } }).select('_id level1MainCategory').lean();
    const catIdToName = {};
    categories.forEach(c => { catIdToName[c._id.toString()] = c.level1MainCategory; });
    const productCatMap = {};
    products.forEach(p => { productCatMap[p._id.toString()] = catIdToName[p.categoryId?.toString()] || 'Uncategorised'; });

    // ── 4. Helper: compute stats for a given set of orders/invoices/budgets/payments ──
    const computeStats = (scopedOrders, scopedInvoices, scopedBudgets, scopedPayments) => {
      // Order counts by status
      const ordersByStatus = scopedOrders.reduce((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {});

      // Total spend = sum of grandTotal of delivered/completed orders
      const completedStatuses = ['delivered', 'completed', 'invoiced'];
      const totalSpend = scopedOrders
        .filter(o => completedStatuses.includes(o.status))
        .reduce((s, o) => s + (o.totals?.grandTotal || 0), 0);

      // Committed spend = approved orders not yet delivered (open POs)
      const committedStatuses = ['approved', 'processing', 'shipped', 'dispatched'];
      const committedSpend = scopedOrders
        .filter(o => committedStatuses.includes(o.status))
        .reduce((s, o) => s + (o.totals?.grandTotal || 0), 0);

      // Pending approvals
      const pendingApprovals = scopedOrders.filter(
        o => o.approvalStatus === 'pending'
      ).length;

      // Budget: use the most recent active budget
      const activeBudget = scopedBudgets.length > 0
        ? scopedBudgets.reduce((latest, b) =>
            new Date(b.startDate) > new Date(latest.startDate) ? b : latest
          )
        : null;

      const budgetAllocated = activeBudget?.allocatedAmount || 0;
      const budgetUsed      = activeBudget?.usedAmount || 0;
      const budgetAvailable = activeBudget?.availableAmount || 0;

      // Invoice stats
      const invoiceStats = scopedInvoices.reduce((acc, inv) => {
        acc[inv.status] = (acc[inv.status] || 0) + 1;
        acc.totalAmount = (acc.totalAmount || 0) + (inv.totals?.grandTotal || 0);
        if (inv.status === 'paid') acc.paidAmount = (acc.paidAmount || 0) + (inv.totals?.grandTotal || 0);
        if (inv.status === 'overdue') acc.overdueAmount = (acc.overdueAmount || 0) + (inv.totals?.grandTotal || 0);
        return acc;
      }, { totalAmount: 0, paidAmount: 0, overdueAmount: 0 });

      // Payment stats
      const paymentStats = scopedPayments.reduce((acc, p) => {
        acc.totalDue   = (acc.totalDue || 0) + (p.totalDue || 0);
        acc.totalPaid  = (acc.totalPaid || 0) + (p.status === 'paid' ? p.totalDue : 0);
        acc.totalOverdue = (acc.totalOverdue || 0) + (p.status === 'overdue' ? p.totalDue : 0);
        acc[p.status]  = (acc[p.status] || 0) + 1;
        return acc;
      }, { totalDue: 0, totalPaid: 0, totalOverdue: 0 });

      // Order fulfilment lifecycle — count per stage
      const lifecycle = [
        { stage: 'PR Raised',         count: scopedOrders.length },
        { stage: 'Approved',          count: scopedOrders.filter(o => ['approved', 'processing', 'shipped', 'delivered', 'completed', 'invoiced'].includes(o.status)).length },
        { stage: 'PO Issued',         count: scopedOrders.filter(o => ['processing', 'shipped', 'delivered', 'completed', 'invoiced'].includes(o.status)).length },
        { stage: 'GRN Received',      count: scopedOrders.filter(o => ['delivered', 'completed', 'invoiced'].includes(o.status)).length },
        { stage: 'Invoice Processed', count: scopedInvoices.filter(i => ['sent', 'paid', 'overdue', 'settled'].includes(i.status)).length },
        { stage: 'Payment Released',  count: scopedPayments.filter(p => p.status === 'paid').length },
      ];

      // Category spend breakdown from order items — using productCatMap
      const categorySpend = {};
      scopedOrders
        .filter(o => completedStatuses.includes(o.status))
        .forEach(o => {
          (o.items || []).forEach(item => {
            const cat = productCatMap[item.productId?.toString()] || 'Uncategorised';
            categorySpend[cat] = (categorySpend[cat] || 0) + (item.totalAmount || 0);
          });
        });

      const totalCategorySpend = Object.values(categorySpend).reduce((s, v) => s + v, 0) || 1;
      const categoryBreakdown = Object.entries(categorySpend)
        .map(([name, amount]) => ({ name, amount: Math.round(amount), pct: Math.round(amount / totalCategorySpend * 100) }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10);

      // Monthly spend — last 12 months
      const now = new Date();
      const monthlySpend = {};
      for (let m = 11; m >= 0; m--) {
        const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        monthlySpend[key] = { budget: Math.round(budgetAllocated / 12), spend: 0 };
      }
      scopedOrders
        .filter(o => completedStatuses.includes(o.status))
        .forEach(o => {
          const d = new Date(o.createdAt);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (monthlySpend[key] !== undefined)
            monthlySpend[key].spend += Math.round(o.totals?.grandTotal || 0);
        });
      const monthlyData = Object.entries(monthlySpend).map(([month, vals]) => ({ month, ...vals }));

      return {
        totalOrders: scopedOrders.length,
        ordersByStatus,
        totalSpend: Math.round(totalSpend),
        committedSpend: Math.round(committedSpend),
        pendingApprovals,
        monthlyData,
        budget: {
          allocated: budgetAllocated,
          used: budgetUsed,
          available: budgetAvailable,
          period: activeBudget?.period || null,
          startDate: activeBudget?.startDate || null,
          endDate: activeBudget?.endDate || null,
        },
        invoices: invoiceStats,
        payments: paymentStats,
        lifecycle,
        categories: categoryBreakdown,
      };
    };

    // ── 5. Company-level stats (all orders across all branches) ───────────────
    const companyStats = computeStats(orders, invoices, budgets, payments);

    // Override company budget with sum of branch budgets for accuracy
    const branchBudgetTotals = branches.reduce((acc, branch) => {
      const bId = branch._id.toString();
      const bBudgets = budgets.filter(b => b.branchId?.toString() === bId);
      if (bBudgets.length > 0) {
        const latest = bBudgets.reduce((l, b) => new Date(b.startDate) > new Date(l.startDate) ? b : l);
        acc.allocated += latest.allocatedAmount || 0;
        acc.used += latest.usedAmount || 0;
        acc.available += latest.availableAmount || 0;
      }
      return acc;
    }, { allocated: 0, used: 0, available: 0 });
    if (branchBudgetTotals.allocated > 0) {
      companyStats.budget.allocated = branchBudgetTotals.allocated;
      companyStats.budget.used = branchBudgetTotals.used;
      companyStats.budget.available = branchBudgetTotals.available;
    }

    // ── 6. Branch users (central admins + branch admins per branch) ────────────────────
    const User = require('../models/User');
    const allUsers = await User.find({
      customerId: company._id,
      isActive: true,
      role: { $in: ['central_admin', 'branch_admin'] },
    }).select('firstName lastName email role userType branchId lastLogin createdAt').lean();

    const branchUsersMap = {};
    allUsers.forEach(u => {
      const key = u.branchId?.toString() || 'hq';
      if (!branchUsersMap[key]) branchUsersMap[key] = [];
      branchUsersMap[key].push({
        name: `${u.firstName} ${u.lastName}`,
        email: u.email,
        role: u.role,
        lastLogin: u.lastLogin || null,
      });
    });

    // ── 7a. Headquarters stats ──────────────────────────────────────────────
    // HQ orders: branchId is null OR branchId equals company._id (central_admin orders)
    const branchIdStrings = new Set(branchIds.map(id => id.toString()));
    const companyIdStr = company._id.toString();

    const hqOrders   = orders.filter(o => {
      const bid = o.branchId?.toString();
      return !bid || bid === companyIdStr || !branchIdStrings.has(bid);
    });
    const hqInvoices = invoices.filter(i => {
      const bid = i.branchId?.toString();
      return !bid || bid === companyIdStr || !branchIdStrings.has(bid);
    });
    const hqBudgets  = budgets.filter(b => {
      const bid = b.branchId?.toString();
      return !bid || bid === companyIdStr || !branchIdStrings.has(bid);
    });
    const hqPayments = payments.filter(p => {
      const bid = p.branchId?.toString();
      return !bid || bid === companyIdStr || !branchIdStrings.has(bid);
    });
    const hqWallet   = wallets.find(w => !w.branchId || w.branchId.toString() === companyIdStr);

    const hqStats = computeStats(hqOrders, hqInvoices, hqBudgets, hqPayments);
    const hqUsers = branchUsersMap['hq'] || [];

    const headquarters = {
      companyName: company.companyName,
      city: company.billToAddress?.city || null,
      state: company.billToAddress?.state || null,
      gstin: company.gstin || null,
      contact: company.contactDetails || null,
      logoUrl: company.logoUrl || null,
      wallet: {
        balance: hqWallet?.balance || 0,
        holdAmount: hqWallet?.holdAmount || 0,
      },
      users: hqUsers,
      recentOrders: hqOrders
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 10)
        .map(o => ({
          orderNumber: o.orderNumber,
          status: o.status,
          grandTotal: o.totals?.grandTotal || 0,
          itemCount: o.items?.length || 0,
          branchName: 'Headquarters',
          createdAt: o.createdAt,
        })),
      stats: hqStats,
    };

    // ── 7. Per-branch stats ───────────────────────────────────────────────────
    const branchesWithStats = branches.map(branch => {
      const bId = branch._id.toString();

      const branchOrders   = orders.filter(o => o.branchId?.toString() === bId);
      const branchInvoices = invoices.filter(i => i.branchId?.toString() === bId);
      const branchBudgets  = budgets.filter(b => b.branchId?.toString() === bId);
      const branchPayments = payments.filter(p => p.branchId?.toString() === bId);
      const branchWallet   = wallets.find(w => w.branchId?.toString() === bId);

      return {
        _id: branch._id,
        branchName: branch.branchName || branch.companyName,
        branchCode: branch.branchCode,
        city: branch.billToAddress?.city || branch.shipToAddress?.city || null,
        state: branch.billToAddress?.state || branch.shipToAddress?.state || null,
        gstin: branch.gstin || null,
        contact: branch.contactDetails || null,
        createdAt: branch.createdAt,
        wallet: {
          balance: branchWallet?.balance || 0,
          holdAmount: branchWallet?.holdAmount || 0,
        },
        users: branchUsersMap[branch._id.toString()] || [],
        stats: computeStats(branchOrders, branchInvoices, branchBudgets, branchPayments),
      };
    });

    // ── 8. Recent orders — 10 globally + 10 per branch ────────────────────────────────
    const [recentOrders, ...perBranchRecent] = await Promise.all([
      Order.find({
        $or: [{ customerId: company._id }, { branchId: { $in: branchIds } }],
        status: { $nin: ['draft'] },
      }).sort({ createdAt: -1 }).limit(10)
        .select('orderNumber status totals branchId createdAt items').lean(),
      ...branches.map(b =>
        Order.find({ branchId: b._id, status: { $nin: ['draft'] } })
          .sort({ createdAt: -1 }).limit(10)
          .select('orderNumber status totals branchId createdAt items').lean()
      ),
    ]);

    const branchNameMap = {}
    branches.forEach(b => { branchNameMap[b._id.toString()] = b.branchName || b.companyName })

    // Attach per-branch recent orders to each branch
    branches.forEach((b, i) => {
      const bName = b.branchName || b.companyName
      const bRecent = (perBranchRecent[i] || []).map(o => ({
        orderNumber: o.orderNumber,
        status: o.status,
        grandTotal: o.totals?.grandTotal || 0,
        itemCount: o.items?.length || 0,
        branchName: bName,
        createdAt: o.createdAt,
      }))
      const bStats = branchesWithStats.find(bs => bs._id.toString() === b._id.toString())
      if (bStats) bStats.recentOrders = bRecent
    })

    // ── 9. Return ─────────────────────────────────────────────────────────────
    return res.json({
      success: true,
      headquarters,
      company: {
        _id: company._id,
        companyName: company.companyName,
        clientHandle: company.clientHandle,
        logoUrl: company.logoUrl,
        contact: company.contactDetails,
        address: company.billToAddress,
        gstin: company.gstin,
        panNumber: company.panNumber,
        paymentTerms: company.settings?.paymentTerms,
        createdAt: company.createdAt,
      },
      companyStats,
      branches: branchesWithStats,
      recentOrders: recentOrders.map(o => ({
        orderNumber: o.orderNumber,
        status: o.status,
        grandTotal: o.totals?.grandTotal || 0,
        itemCount: o.items?.length || 0,
        branchName: branchNameMap[o.branchId?.toString()] || 'HQ',
        createdAt: o.createdAt,
      })),
    });
  } catch (error) {
    console.error('[CXO Dashboard] Error:', error);
    return res.status(500).json({ error: 'Failed to fetch CXO dashboard data' });
  }
};

const getCXODashboardByHandle = async (req, res) => {
  try {
    const { clientHandle } = req.params;
    const company = await Customer.findOne({
      clientHandle: clientHandle.toLowerCase(),
      customerType: 'main_admin',
      isActive: true,
    }).select('_id');
    if (!company) return res.status(404).json({ error: 'Company not found' });
    req.params.customerId = company._id.toString();
    return getCXODashboard(req, res);
  } catch (error) {
    console.error('[CXO Dashboard by handle] Error:', error);
    return res.status(500).json({ error: 'Failed to fetch CXO dashboard data' });
  }
};

module.exports = { getCXODashboard, getCXODashboardByHandle };
