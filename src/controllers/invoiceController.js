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
    let { paymentTerms, notes = '' } = req.body;

    // Auto-resolve paymentTerms from InvoiceSetting if not explicitly provided
    const InvoiceSetting = require('../models/InvoiceSetting');
    const order = await Order.findById(orderId).populate('items.productId');
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!paymentTerms && order.customerId) {
      // Check branch first, then parent
      let lookupId = order.branchId || order.customerId;
      let setting = await InvoiceSetting.findOne({ customerId: lookupId, isActive: true });
      if (!setting && order.branchId) {
        const Customer = require('../models/Customer');
        const branch = await Customer.findById(order.branchId).select('parentCustomerId mainAdminId');
        const parentId = branch?.parentCustomerId || branch?.mainAdminId;
        if (parentId) setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
      }
      if (setting) paymentTerms = setting.paymentTerms;
    }
    if (!paymentTerms) paymentTerms = 'Net 30';

    // Determine the vendor ID from order (for setting vendorId on invoice)
    const resolvedVendorId = order.assignedVendorId || (order.vendors?.length > 0 ? order.vendors[0].vendorId : null);

    const invoiceableStatuses = ['approved', 'processing', 'placed', 'shipped', 'delivered'];
    if (!invoiceableStatuses.includes(order.status)) {
      return res.status(400).json({ error: 'Invoice can only be generated for approved, processing, shipped or delivered orders' });
    }

    // Check if invoice already exists — return it instead of erroring
    const existingInvoice = await Invoice.findOne({ orderId }).populate('customerId').populate('branchId').populate('orderId');
    if (existingInvoice) {
      return res.status(200).json({ 
        message: 'Invoice already exists for this order',
        invoice: existingInvoice 
      });
    }

    // Calculate due date based on payment terms
    const invoiceDate = new Date();
    const dueDate = new Date(invoiceDate);
    const days = paymentTerms === 'Immediate' ? 0 : (parseInt(paymentTerms.split(' ')[1]) || 30);
    dueDate.setDate(dueDate.getDate() + days);

    // Create simplified invoice structure
    const invoiceData = {
      orderId: order._id,
      invoiceDate,
      dueDate,
      amount: order.totals?.grandTotal || 0,
      paymentTerms,
      notes,
      generatedBy: req.user._id,
      status: 'sent',
      deliveryChallanNumber: order.deliveryChallanNumber || null
    };

    // Copy line items from order into invoice
    if (order.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
      const ad = order.adhocDetails;
      const lineTotal = ad.quotedPrice * ad.quantity;
      invoiceData.items = [{
        name:          ad.itemName,
        sku:           ad.hsnCode || 'ADHOC',
        quantity:      ad.quantity,
        unitPrice:     ad.quotedPrice,
        discountAmount: 0,
        taxableAmount: lineTotal,
        gstRate:       ad.gstPercentage || 0,
        gstAmount:     ad.gstAmount || 0,
        totalAmount:   ad.grandTotalWithGst || lineTotal
      }];
      invoiceData.totals = {
        subtotal:       lineTotal,
        totalDiscount:  0,
        taxableAmount:  lineTotal,
        gstTotal:       ad.gstAmount || 0,
        grandTotal:     ad.grandTotalWithGst || lineTotal
      };
    } else if (order.items && order.items.length > 0) {
      invoiceData.items = order.items.map(item => ({
        name:          item.name || item.productId?.name || 'Item',
        sku:           item.sku  || item.productId?.sku  || '',
        hsnCode:       item.productId?.pricing?.hsnCode || item.hsnCode || '',
        quantity:      item.quantity,
        unitPrice:     item.unitPrice,
        discountAmount: item.discountAmount || 0,
        taxableAmount: item.taxableAmount,
        gstRate:       item.gstRate,
        gstAmount:     item.gstAmount,
        totalAmount:   item.totalAmount
      }));
      invoiceData.totals = {
        subtotal:      order.totals.subtotal,
        totalDiscount: order.totals.totalDiscount || 0,
        taxableAmount: order.totals.taxableAmount,
        gstTotal:      order.totals.gstTotal,
        grandTotal:    order.totals.grandTotal
      };
    }
    
    // Copy billing address from order; if empty, fetch from customer/branch
    const Customer = require('../models/Customer');
    let billAddr = order.billingAddress;
    let gstin = order.branchGstin || '';
    let gstTradeName = order.gstTradeName || '';

    if (!billAddr?.addressLine1) {
      const lookupId = order.branchId || order.customerId;
      if (lookupId) {
        const cust = await Customer.findById(lookupId).select('billToAddress gstin gstTradeName companyName');
        if (cust?.billToAddress?.addressLine1) {
          billAddr = cust.billToAddress;
          gstin = gstin || cust.gstin || '';
          gstTradeName = gstTradeName || cust.gstTradeName || cust.companyName || '';
        }
      }
    }

    if (billAddr?.addressLine1) {
      invoiceData.billingAddress = {
        branchName:   '',
        addressLine1: billAddr.addressLine1 || '',
        addressLine2: billAddr.addressLine2 || '',
        city:         billAddr.city         || '',
        state:        billAddr.state        || '',
        pincode:      billAddr.pincode      || '',
        country:      billAddr.country      || 'India',
        gstin,
        gstTradeName
      };
    }

    // Copy shipping address from order (selected/entered at order placement)
    if (order.shippingAddress?.addressLine1) {
      invoiceData.shippingAddress = {
        addressLine1: order.shippingAddress.addressLine1 || '',
        addressLine2: order.shippingAddress.addressLine2 || '',
        city:         order.shippingAddress.city         || '',
        state:        order.shippingAddress.state        || '',
        pincode:      order.shippingAddress.pincode      || '',
        country:      order.shippingAddress.country      || 'India'
      };
    }

    // Add customerId only if it exists
    if (order.customerId) {
      invoiceData.customerId = order.customerId;
    }
    
    // Add branchId only if it exists
    if (order.branchId) {
      invoiceData.branchId = order.branchId;
    }

    const invoice = new Invoice(invoiceData);

    // Set vendorId on invoice for payment cycle tracking
    if (resolvedVendorId) {
      invoice.vendorId = resolvedVendorId;
    }

    await invoice.save();

    // Attach invoice to a payment cycle
    try {
      const { attachInvoiceToCycle } = require('../controllers/paymentCycleController');
      await attachInvoiceToCycle(invoice);
    } catch (cycleErr) {
      console.error('PaymentCycle attach failed (non-fatal):', cycleErr.message);
    }

    // Update order with invoice reference
    order.invoiceId = invoice._id;
    order.invoiceStatus = 'generated';
    await order.save();

    // Update associated delivery challan's invoice status
    await DeliveryChallan.findOneAndUpdate(
      { orderId: order._id, status: 'generated' },
      { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: new Date() }
    );

    res.status(201).json({ 
      message: 'Invoice generated successfully',
      invoice 
    });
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
    const { status, customerId, branchId, search, page = 1, limit = 20 } = req.query;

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
