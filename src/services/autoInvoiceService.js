const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const InvoiceSetting = require('../models/InvoiceSetting');
const Product = require('../models/Product');

const TERMS_DAYS = { 'Net 15': 15, 'Net 30': 30, 'Net 45': 45, 'Net 60': 60, 'Immediate': 0 };

async function generateInvoiceForOrder(order, generatedByUserId) {
  // Skip if invoice already exists for this order
  const existing = await Invoice.findOne({ orderId: order._id });
  if (existing) {
    console.log(`Invoice ${existing.invoiceNumber} already exists for order ${order.orderNumber}, skipping.`);
    return existing;
  }

  // Reload order with populated items if needed
  if (!order.populated('items.productId')) {
    await order.populate('items.productId', 'name sku pricing');
  }

  // Resolve payment terms from InvoiceSetting
  let paymentTerms = 'Immediate';
  let setting = null;

  if (order.customerId) {
    const lookupId = order.branchId || order.customerId;
    setting = await InvoiceSetting.findOne({ customerId: lookupId, isActive: true });
    if (!setting && order.branchId) {
      const branch = await Customer.findById(order.branchId).select('parentCustomerId mainAdminId');
      const parentId = branch?.parentCustomerId || branch?.mainAdminId;
      if (parentId) setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
    }
    if (setting) paymentTerms = setting.paymentTerms;
  }

  const cycleDays = TERMS_DAYS[paymentTerms] ?? 30;
  const isNetTerms = paymentTerms !== 'Immediate';

  // Determine HQ vs branch
  const customer = await Customer.findById(order.customerId)
    .select('companyName customerType parentCustomerId mainAdminId billToAddress gstin gstTradeName');
  const isBranch = customer?.customerType === 'branch';
  const hqId = isBranch ? (customer.parentCustomerId || customer.mainAdminId) : order.customerId;
  const branchId = isBranch ? order.customerId : (order.branchId || null);

  const invoiceDate = new Date();
  const dueDate = new Date(invoiceDate);
  dueDate.setDate(dueDate.getDate() + cycleDays);

  // Build line items
  let items = [];
  let subtotal = 0, totalDiscount = 0, taxableAmount = 0, gstTotal = 0, grandTotal = 0;

  if (order.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
    const ad = order.adhocDetails;
    const lineTotal = ad.quotedPrice * ad.quantity;
    items = [{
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
    }];
    subtotal = lineTotal;
    taxableAmount = lineTotal;
    gstTotal = ad.gstAmount || 0;
    grandTotal = ad.grandTotalWithGst || lineTotal;
  } else if (order.items?.length > 0) {
    for (const item of order.items) {
      items.push({
        name: item.name || item.productId?.name || 'Item',
        sku: item.sku || item.productId?.sku || '',
        hsnCode: item.productId?.pricing?.hsnCode || item.hsnCode || '',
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
    subtotal = order.totals?.subtotal || 0;
    totalDiscount = order.totals?.totalDiscount || 0;
    taxableAmount = order.totals?.taxableAmount || 0;
    gstTotal = order.totals?.gstTotal || 0;
    grandTotal = order.totals?.grandTotal || 0;
  }

  const invoiceData = {
    invoiceDate,
    dueDate,
    amount: grandTotal,
    paymentTerms,
    items,
    totals: { subtotal, totalDiscount, taxableAmount, gstTotal, grandTotal },
    generatedBy: generatedByUserId,
    status: 'sent',
    deliveryChallanNumber: order.deliveryChallanNumber || null
  };

  // Net terms → consolidated invoice type with billing period and orderIds
  if (isNetTerms) {
    invoiceData.invoiceType = 'consolidated';
    invoiceData.orderIds = [order._id];
    invoiceData.customerId = hqId;
    if (branchId) invoiceData.branchId = branchId;
    const periodEnd = new Date();
    periodEnd.setHours(23, 59, 59, 999);
    invoiceData.billingPeriod = { startDate: invoiceDate, endDate: periodEnd };
    invoiceData.notes = `Invoice for order ${order.orderNumber} delivered on ${invoiceDate.toLocaleDateString('en-IN')}`;
  } else {
    // Immediate — single invoice linked directly to orderId
    invoiceData.invoiceType = 'single';
    invoiceData.orderId = order._id;
    if (order.customerId) invoiceData.customerId = order.customerId;
    if (order.branchId) invoiceData.branchId = order.branchId;
  }

  // Billing address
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
      branchName: customer?.companyName || '',
      addressLine1: billAddr.addressLine1 || '',
      addressLine2: billAddr.addressLine2 || '',
      city: billAddr.city || '',
      state: billAddr.state || '',
      pincode: billAddr.pincode || '',
      country: billAddr.country || 'India',
      gstin,
      gstTradeName
    };
  }

  if (order.shippingAddress?.addressLine1) {
    invoiceData.shippingAddress = {
      addressLine1: order.shippingAddress.addressLine1 || '',
      addressLine2: order.shippingAddress.addressLine2 || '',
      city: order.shippingAddress.city || '',
      state: order.shippingAddress.state || '',
      pincode: order.shippingAddress.pincode || '',
      country: order.shippingAddress.country || 'India'
    };
  }

  const resolvedVendorId = order.assignedVendorId || (order.vendors?.length > 0 ? order.vendors[0].vendorId : null);

  const invoice = new Invoice(invoiceData);
  if (resolvedVendorId) invoice.vendorId = resolvedVendorId;

  await invoice.save();

  // Attach to payment cycle (non-fatal)
  try {
    const { attachInvoiceToCycle } = require('../controllers/paymentCycleController');
    await attachInvoiceToCycle(invoice);
  } catch (cycleErr) {
    console.error('PaymentCycle attach failed (non-fatal):', cycleErr.message);
  }

  // Link invoice to ClientPayment record (non-fatal)
  try {
    const { linkInvoiceToPayment } = require('../services/paymentService');
    await linkInvoiceToPayment(order._id, invoice._id);
  } catch (linkErr) {
    console.error('Invoice-Payment link failed (non-fatal):', linkErr.message);
  }

  // Update order with invoice reference
  order.invoiceId = invoice._id;
  order.invoiceStatus = 'generated';
  await order.save({ validateModifiedOnly: true });

  // Update delivery challan invoice status
  const DeliveryChallan = require('../models/DeliveryChallan');
  await DeliveryChallan.findOneAndUpdate(
    { orderId: order._id, status: 'generated' },
    { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: new Date() }
  );

  console.log(`Auto-generated invoice ${invoice.invoiceNumber} for order ${order.orderNumber} (${paymentTerms})`);
  return invoice;
}

module.exports = { generateInvoiceForOrder };
