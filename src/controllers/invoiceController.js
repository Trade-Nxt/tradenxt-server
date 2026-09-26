const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const DeliveryChallan = require('../models/DeliveryChallan');
const User = require('../models/User');
const Product = require('../models/Product');
const { generateCombinedInvoice } = require('../services/invoiceService');

// Generate invoice from approved order
exports.generateInvoice = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findById(orderId).populate('items.productId');
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const invoiceableStatuses = ['approved', 'processing', 'placed', 'shipped', 'delivered'];
    if (!invoiceableStatuses.includes(order.status)) {
      return res.status(400).json({ error: 'Invoice can only be generated for approved, processing, shipped or delivered orders' });
    }

    // Check if invoice already exists — return it instead of erroring
    const existingInvoice = await Invoice.findOne({ orderId, invoiceType: 'single' })
      .populate('customerId').populate('branchId').populate('orderId');
    if (existingInvoice) {
      return res.status(200).json({ message: 'Invoice already exists for this order', invoice: existingInvoice });
    }

    const { generateInvoiceForOrder } = require('../services/autoInvoiceService');
    const invoice = await generateInvoiceForOrder(order, req.user._id, new Date());

    const populated = await Invoice.findById(invoice._id)
      .populate('customerId').populate('branchId').populate('orderId');
    res.status(201).json({ message: 'Invoice generated successfully', invoice: populated });
  } catch (error) {
    console.error('Generate invoice error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate invoice' });
  }
};

// Helper: mark sent invoices as overdue if dueDate has passed
// Scoped only by invoiceType so all eligible invoices are synced regardless of client/branch filter
async function syncOverdueStatus(invoiceTypeFilter) {
  await Invoice.updateMany(
    { ...invoiceTypeFilter, status: 'sent', dueDate: { $lte: new Date() } },
    { $set: { status: 'overdue' } }
  );
}

// Helper: sync single invoice statuses to match their consolidated invoice's status
async function syncSingleInvoiceStatusFromConsolidated() {
  // Find all overdue/paid consolidated invoices
  const closedConsolidated = await Invoice.find({
    invoiceType: 'consolidated',
    status: { $in: ['overdue', 'paid'] },
    orderIds: { $exists: true, $not: { $size: 0 } }
  }).select('_id status dueDate orderIds');

  for (const ci of closedConsolidated) {
    if (!ci.orderIds?.length) continue;
    // Sync status AND dueDate so "Xd overdue" is consistent with the consolidated
    await Invoice.updateMany(
      {
        invoiceType: 'single',
        orderId: { $in: ci.orderIds },
        status: { $nin: [ci.status, 'paid', 'cancelled'] }
      },
      { $set: { status: ci.status, dueDate: ci.dueDate } }
    );
  }
}

// Get consolidated invoices only
exports.getConsolidatedInvoices = async (req, res) => {
  try {
    const { customerId, branchId, status, search, page = 1, limit = 20 } = req.query;
    const baseFilter = { invoiceType: 'consolidated' };

    const role = req.user.role || req.user.userType;
    if (role === 'branch_admin') {
      // branch_admin: only their own branch's consolidated invoices
      const custId = req.user.customerId?._id || req.user.customerId;
      const userBranchId = req.user.branchId?._id || req.user.branchId || null;
      baseFilter.customerId = custId;
      baseFilter.branchId = userBranchId;
    } else if (role === 'central_admin') {
      const custId = req.user.customerId?._id || req.user.customerId;
      const userBranchId = req.user.branchId?._id || req.user.branchId || null;
      baseFilter.customerId = custId;
      // central_admin: HQ (branchId=null) sees HQ invoices; branch sees their branch invoices
      if (branchId === 'none') baseFilter.branchId = null;
      else if (branchId) baseFilter.branchId = branchId;
      else baseFilter.branchId = userBranchId;
    } else if (role === 'super_admin') {
      if (customerId) baseFilter.customerId = customerId;
      if (branchId === 'none') baseFilter.branchId = null;
      else if (branchId) baseFilter.branchId = branchId;
    }

    await syncOverdueStatus({ invoiceType: 'consolidated' });
    await syncSingleInvoiceStatusFromConsolidated();

    const filter = { ...baseFilter };
    if (status) filter.status = status;
    if (search) filter.invoiceNumber = { $regex: search, $options: 'i' };

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'companyName')
      .populate('branchId', 'companyName branchName parentCustomerId')
      .populate('orderIds', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Invoice.countDocuments(filter);
    res.json({ invoices, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    console.error('Get consolidated invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch consolidated invoices' });
  }
};

// Get all invoices (admin)
exports.getAllInvoices = async (req, res) => {
  try {
    const { status, customerId, branchId, search, page = 1, limit = 20, isVendorInvoice, threeWayMatchStatus } = req.query;

    // ── Vendor invoice tab: separate query path ───────────────────────────────
    if (isVendorInvoice === 'true') {
      const filter = { isVendorInvoice: true };
      if (threeWayMatchStatus) filter['threeWayMatch.status'] = threeWayMatchStatus;
      if (search) filter.invoiceNumber = { $regex: search, $options: 'i' };
      const invoices = await Invoice.find(filter)
        .populate('vendorId', 'companyName vendorCode')
        .populate('vendorOrderId', 'vendorOrderNumber')
        .sort({ createdAt: -1 })
        .limit(limit * 1)
        .skip((page - 1) * limit)
        .lean();
      const total = await Invoice.countDocuments(filter);
      return res.json({ invoices, totalPages: Math.ceil(total / limit), currentPage: page, total });
    }

    const baseFilter = { invoiceType: { $in: ['single', 'combined'] }, isVendorInvoice: { $ne: true } };

    const role = req.user.role || req.user.userType;
    if (role === 'branch_admin') {
      // branch_admin: only invoices for orders they personally placed (mirrors orders scoping)
      const custId = req.user.customerId?._id || req.user.customerId;
      const myOrderIds = await Order.find({ customerId: custId, placedBy: req.user._id }).distinct('_id');
      baseFilter.orderId = { $in: myOrderIds };
    } else if (role === 'central_admin') {
      const custId = req.user.customerId?._id || req.user.customerId;
      const userBranchId = req.user.branchId?._id || req.user.branchId || null;
      baseFilter.customerId = custId;
      // central_admin: HQ (branchId=null) sees HQ invoices; branch sees their branch invoices
      if (branchId === 'none') baseFilter.branchId = null;
      else if (branchId) baseFilter.branchId = branchId;
      else baseFilter.branchId = userBranchId;
    } else if (role === 'super_admin') {
      if (customerId) baseFilter.customerId = customerId;
      if (branchId === 'none') baseFilter.branchId = null;
      else if (branchId) baseFilter.branchId = branchId;
    }

    await syncOverdueStatus({ invoiceType: { $in: ['single', 'combined'] } });
    await syncSingleInvoiceStatusFromConsolidated();

    const filter = { ...baseFilter };
    if (status) filter.status = status;
    if (search) filter.invoiceNumber = { $regex: search, $options: 'i' };

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'companyName')
      .populate('branchId', 'companyName branchName parentCustomerId')
      .populate({ path: 'orderId', select: 'orderNumber placedBy', populate: { path: 'placedBy', select: 'firstName lastName userType' } })
      .populate('orderIds', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Invoice.countDocuments(filter);

    // Attach consolidated invoice reference to each single invoice
    const orderIds = invoices.map(i => i.orderId?._id).filter(Boolean);
    const consolidatedInvoices = orderIds.length
      ? await Invoice.find({ invoiceType: 'consolidated', orderIds: { $in: orderIds } }).select('_id invoiceNumber orderIds forceClosedDueToSettingChange')
      : [];
    const orderToConsolidated = {};
    for (const ci of consolidatedInvoices) {
      for (const oid of ci.orderIds) {
        orderToConsolidated[oid.toString()] = { _id: ci._id, invoiceNumber: ci.invoiceNumber };
      }
    }
    const enriched = invoices.map(inv => {
      const plain = inv.toObject();
      const oid = plain.orderId?._id?.toString();
      if (oid && orderToConsolidated[oid]) plain.consolidatedInvoice = orderToConsolidated[oid];
      return plain;
    });

    res.json({ invoices: enriched, totalPages: Math.ceil(total / limit), currentPage: page, total });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

// Get single invoice
exports.getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId')
      .populate('branchId')
      .populate('orderId')
      .populate('orderIds', 'orderNumber orderType status totals createdAt deliveryChallanNumber');

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    // Manually populate generatedBy, handling hardcoded admin/system
    const populatedInvoice = invoice.toObject();
    
    if (populatedInvoice.generatedBy && populatedInvoice.generatedBy !== 'admin' && populatedInvoice.generatedBy !== 'system') {
      try {
        const user = await User.findById(populatedInvoice.generatedBy).select('firstName lastName email');
        if (user) {
          populatedInvoice.generatedBy = user;
        }
      } catch (err) {
        // Keep original generatedBy if population fails
      }
    } else if (populatedInvoice.generatedBy === 'admin') {
      populatedInvoice.generatedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin'
      };
    } else if (populatedInvoice.generatedBy === 'system') {
      populatedInvoice.generatedBy = {
        _id: 'system',
        firstName: 'System',
        lastName: 'Auto'
      };
    }

    // Enrich items with hsnCode from product if missing
    if (populatedInvoice.items?.length > 0) {
      for (const item of populatedInvoice.items) {
        if (!item.hsnCode && item.sku) {
          const prod = await Product.findOne({ sku: item.sku }).select('pricing.hsnCode');
          if (prod?.pricing?.hsnCode) item.hsnCode = prod.pricing.hsnCode;
        }
      }
    }

    res.json({ invoice: populatedInvoice });
  } catch (error) {
    console.error('Get invoice error:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// Get invoice by order ID
exports.getInvoiceByOrderId = async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ orderId: req.params.orderId })
      .populate('customerId')
      .populate('branchId')
      .populate('orderId');

    if (!invoice) {
      return res.json({ 
        invoice: null, 
        message: 'No invoice generated for this order yet' 
      });
    }

    // Manually populate generatedBy, handling hardcoded admin/system
    const populatedInvoice = invoice.toObject();
    
    if (populatedInvoice.generatedBy && populatedInvoice.generatedBy !== 'admin' && populatedInvoice.generatedBy !== 'system') {
      try {
        const user = await User.findById(populatedInvoice.generatedBy).select('firstName lastName email');
        if (user) {
          populatedInvoice.generatedBy = user;
        }
      } catch (err) {
        // Keep original generatedBy if population fails
      }
    } else if (populatedInvoice.generatedBy === 'admin') {
      populatedInvoice.generatedBy = {
        _id: 'admin',
        firstName: 'TradeNXT',
        lastName: 'Admin'
      };
    } else if (populatedInvoice.generatedBy === 'system') {
      populatedInvoice.generatedBy = {
        _id: 'system',
        firstName: 'System',
        lastName: 'Auto'
      };
    }

    res.json({ invoice: populatedInvoice });
  } catch (error) {
    console.error('Get invoice by order error:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// Get customer invoices (for customer portal)
exports.getCustomerInvoices = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const filter = { customerId };
    if (status) filter.status = status;

    const invoices = await Invoice.find(filter)
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Invoice.countDocuments(filter);

    res.json({
      invoices,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get customer invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

// Update invoice status
exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const invoice = await Invoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    invoice.status = status;
    if (status === 'paid') {
      invoice.paidAt = new Date();
    }

    await invoice.save();

    res.json({ 
      message: 'Invoice status updated successfully',
      invoice 
    });
  } catch (error) {
    console.error('Update invoice status error:', error);
    res.status(500).json({ error: 'Failed to update invoice status' });
  }
};

// Generate combined invoice from multiple delivery challans — super_admin only
exports.generateCombinedInvoice = async (req, res) => {
  try {
    const { challanIds, paymentTerms, notes, billingPeriod } = req.body;

    if (!Array.isArray(challanIds) || challanIds.length === 0) {
      return res.status(400).json({ success: false, message: 'challanIds must be a non-empty array' });
    }
    if (challanIds.length > 50) {
      return res.status(400).json({ success: false, message: 'Cannot combine more than 50 challans' });
    }
    const validTerms = ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60'];
    if (!validTerms.includes(paymentTerms)) {
      return res.status(400).json({ success: false, message: 'paymentTerms must be one of: Net 15, Net 30, Net 45, Net 60' });
    }
    if (billingPeriod?.startDate && billingPeriod?.endDate) {
      if (new Date(billingPeriod.endDate) <= new Date(billingPeriod.startDate)) {
        return res.status(400).json({ success: false, message: 'billingPeriod endDate must be after startDate' });
      }
    }

    const invoice = await generateCombinedInvoice({
      challanIds,
      paymentTerms,
      notes,
      billingPeriod,
      generatedBy: req.user._id
    });

    return res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    console.error('Generate combined invoice error:', err);
    return res.status(400).json({ success: false, message: err.message });
  }
};

// Get challans covered by a combined invoice
exports.getInvoiceChallans = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const challanIds = invoice.challans.map(c => c.challanId);
    const challans = await DeliveryChallan.find({ _id: { $in: challanIds } })
      .populate('orderId', 'orderNumber orderType status');

    res.json({ success: true, data: challans });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Manually trigger consolidated invoice generation (super_admin only)
exports.triggerConsolidatedInvoicing = async (req, res) => {
  try {
    const { runConsolidatedInvoicing } = require('../services/consolidatedInvoiceService');
    const results = await runConsolidatedInvoicing();
    res.json({ success: true, data: results });
  } catch (err) {
    console.error('Manual consolidated invoicing error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
};

// Get orders covered by a consolidated invoice
exports.getConsolidatedOrders = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    if (invoice.invoiceType !== 'consolidated') {
      return res.status(400).json({ error: 'Not a consolidated invoice' });
    }

    const orders = await Order.find({ _id: { $in: invoice.orderIds } })
      .select('orderNumber orderType status totals createdAt deliveryChallanNumber assignedVendorName')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
