const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const InvoiceSetting = require('../models/InvoiceSetting');
const { ORDER_STATUS } = require('../config/constants');

const TERMS_DAYS = { 'Net 15': 15, 'Net 30': 30, 'Net 45': 45, 'Net 60': 60 };

/**
 * Run consolidated invoice generation for all eligible customers.
 * Called daily at 00:05 by cron.
 */
async function runConsolidatedInvoicing() {
  const settings = await InvoiceSetting.find({
    isActive: true,
    paymentTerms: { $in: ['Net 15', 'Net 30', 'Net 45', 'Net 60'] }
  });

  const results = { generated: 0, skipped: 0, errors: [] };

  for (const setting of settings) {
    try {
      const generated = await generateForCustomer(setting);
      if (generated) results.generated++;
      else results.skipped++;
    } catch (err) {
      results.errors.push({ customerId: setting.customerId, error: err.message });
    }
  }

  return results;
}

/**
 * Generate consolidated invoice for a single customer/branch setting.
 */
async function generateForCustomer(setting) {
  const cycleDays = TERMS_DAYS[setting.paymentTerms];
  if (!cycleDays) return false;

  // Determine if this setting is for a branch or HQ
  const customer = await Customer.findById(setting.customerId)
    .select('companyName customerType parentCustomerId mainAdminId billToAddress gstin gstTradeName');
  if (!customer) return false;

  const isBranch = customer.customerType === 'branch';
  const hqId = isBranch ? (customer.parentCustomerId || customer.mainAdminId) : setting.customerId;
  const branchId = isBranch ? setting.customerId : null;

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  // Find last consolidated invoice for this exact customer/branch combo
  const lastInvoiceFilter = { invoiceType: 'consolidated', customerId: hqId };
  if (branchId) lastInvoiceFilter.branchId = branchId;
  else lastInvoiceFilter.branchId = null;

  const lastInvoice = await Invoice.findOne(lastInvoiceFilter)
    .sort({ createdAt: -1 })
    .select('billingPeriod createdAt');

  let periodStart;
  if (lastInvoice?.billingPeriod?.endDate) {
    periodStart = new Date(lastInvoice.billingPeriod.endDate);
    periodStart.setDate(periodStart.getDate() + 1);
  } else {
    // First cycle: start from N days ago
    periodStart = new Date(now);
    periodStart.setDate(periodStart.getDate() - cycleDays);
  }
  periodStart.setHours(0, 0, 0, 0);

  // Check if a full cycle has elapsed
  const daysSinceStart = Math.floor((now - periodStart) / (1000 * 60 * 60 * 24));
  if (daysSinceStart < cycleDays) return false;

  // Period end is periodStart + cycleDays - 1
  const periodEnd = new Date(periodStart);
  periodEnd.setDate(periodEnd.getDate() + cycleDays - 1);
  periodEnd.setHours(23, 59, 59, 999);

  // Build order query based on whether this is branch or HQ setting
  const orderFilter = {
    status: ORDER_STATUS.DELIVERED,
    invoiceId: null,
    createdAt: { $gte: periodStart, $lte: periodEnd }
  };

  if (branchId) {
    // Branch setting: orders placed by this branch
    orderFilter.branchId = branchId;
  } else {
    // HQ setting: orders placed directly by HQ (no branch)
    orderFilter.customerId = hqId;
    orderFilter.branchId = null;
  }

  const orders = await Order.find(orderFilter)
    .populate('items.productId', 'name sku pricing');

  if (orders.length === 0) return false;

  // Aggregate items and totals
  let allItems = [];
  let subtotal = 0, totalDiscount = 0, taxableAmount = 0, gstTotal = 0, grandTotal = 0;

  for (const order of orders) {
    if (order.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
      const ad = order.adhocDetails;
      const lineTotal = ad.quotedPrice * ad.quantity;
      allItems.push({
        name: ad.itemName,
        sku: ad.hsnCode || 'ADHOC',
        quantity: ad.quantity,
        unitPrice: ad.quotedPrice,
        discountAmount: 0,
        taxableAmount: lineTotal,
        gstRate: ad.gstPercentage || 0,
        gstAmount: ad.gstAmount || 0,
        totalAmount: ad.grandTotalWithGst || lineTotal,
        challanNumber: order.deliveryChallanNumber || ''
      });
      subtotal += lineTotal;
      taxableAmount += lineTotal;
      gstTotal += (ad.gstAmount || 0);
      grandTotal += (ad.grandTotalWithGst || lineTotal);
    } else if (order.items?.length > 0) {
      for (const item of order.items) {
        allItems.push({
          name: item.name || item.productId?.name || 'Item',
          sku: item.sku || item.productId?.sku || '',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount || 0,
          taxableAmount: item.taxableAmount,
          gstRate: item.gstRate,
          gstAmount: item.gstAmount,
          totalAmount: item.totalAmount,
          challanNumber: order.deliveryChallanNumber || ''
        });
      }
      subtotal += (order.totals?.subtotal || 0);
      totalDiscount += (order.totals?.totalDiscount || 0);
      taxableAmount += (order.totals?.taxableAmount || 0);
      gstTotal += (order.totals?.gstTotal || 0);
      grandTotal += (order.totals?.grandTotal || 0);
    }
  }

  const invoiceDate = new Date();
  const dueDate = new Date(invoiceDate);
  dueDate.setDate(dueDate.getDate() + cycleDays);

  const invoiceData = {
    customerId: hqId,
    branchId: branchId,
    invoiceType: 'consolidated',
    orderIds: orders.map(o => o._id),
    invoiceDate,
    dueDate,
    amount: grandTotal,
    paymentTerms: setting.paymentTerms,
    items: allItems,
    totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
    billingPeriod: { startDate: periodStart, endDate: periodEnd },
    generatedBy: 'system',
    status: 'sent',
    notes: `Consolidated invoice for ${orders.length} delivered orders (${periodStart.toLocaleDateString('en-IN')} – ${periodEnd.toLocaleDateString('en-IN')})`
  };

  // Billing address from the setting's customer (branch or HQ)
  if (customer?.billToAddress?.addressLine1) {
    invoiceData.billingAddress = {
      branchName: customer.companyName || '',
      addressLine1: customer.billToAddress.addressLine1 || '',
      addressLine2: customer.billToAddress.addressLine2 || '',
      city: customer.billToAddress.city || '',
      state: customer.billToAddress.state || '',
      pincode: customer.billToAddress.pincode || '',
      country: customer.billToAddress.country || 'India',
      gstin: customer.gstin || '',
      gstTradeName: customer.gstTradeName || customer.companyName || ''
    };
  }

  const invoice = new Invoice(invoiceData);
  await invoice.save();

  // Link orders to this invoice
  await Order.updateMany(
    { _id: { $in: orders.map(o => o._id) } },
    { $set: { invoiceId: invoice._id, invoiceStatus: 'generated' } }
  );

  console.log(`[ConsolidatedInvoice] Generated ${invoice.invoiceNumber} for customer ${setting.customerId} — ${orders.length} orders, ₹${grandTotal}`);
  return true;
}

module.exports = { runConsolidatedInvoicing, generateForCustomer };
