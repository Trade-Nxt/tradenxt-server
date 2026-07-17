const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const Customer = require('../models/Customer');
const InvoiceSetting = require('../models/InvoiceSetting');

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

  // Resolve payment terms from InvoiceSetting (client-level)
  let paymentTerms = null;

  if (order.customerId) {
    let lookupId = order.branchId || order.customerId;
    let setting = await InvoiceSetting.findOne({ customerId: lookupId, isActive: true });
    if (!setting && order.branchId) {
      const branch = await Customer.findById(order.branchId).select('parentCustomerId mainAdminId');
      const parentId = branch?.parentCustomerId || branch?.mainAdminId;
      if (parentId) setting = await InvoiceSetting.findOne({ customerId: parentId, isActive: true });
    }
    if (setting) paymentTerms = setting.paymentTerms;
  }

  // If customer has Net terms, skip auto-generation — consolidated cron handles it
  if (paymentTerms && paymentTerms !== 'Immediate') {
    console.log(`Order ${order.orderNumber} has ${paymentTerms} terms — skipping auto-invoice, consolidated cron will handle.`);
    return null;
  }

  // Default to Immediate for customers without a configured setting
  if (!paymentTerms) paymentTerms = 'Immediate';

  // Determine the vendor ID from order (for setting vendorId on invoice)
  const resolvedVendorId = order.assignedVendorId || (order.vendors?.length > 0 ? order.vendors[0].vendorId : null);

  // Calculate due date
  const invoiceDate = new Date();
  const dueDate = new Date(invoiceDate);
  const days = paymentTerms === 'Immediate' ? 0 : (parseInt(paymentTerms.split(' ')[1]) || 30);
  dueDate.setDate(dueDate.getDate() + days);

  // Build invoice data
  const invoiceData = {
    orderId: order._id,
    invoiceDate,
    dueDate,
    amount: order.totals?.grandTotal || 0,
    paymentTerms,
    notes: '',
    generatedBy: generatedByUserId,
    status: 'sent',
    deliveryChallanNumber: order.deliveryChallanNumber || null
  };

  // Build line items
  if (order.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
    const ad = order.adhocDetails;
    const lineTotal = ad.quotedPrice * ad.quantity;
    invoiceData.items = [{
      name: ad.itemName,
      sku: ad.hsnCode || 'ADHOC',
      quantity: ad.quantity,
      unitPrice: ad.quotedPrice,
      discountAmount: 0,
      taxableAmount: lineTotal,
      gstRate: ad.gstPercentage || 0,
      gstAmount: ad.gstAmount || 0,
      totalAmount: ad.grandTotalWithGst || lineTotal
    }];
    invoiceData.totals = {
      subtotal: lineTotal,
      totalDiscount: 0,
      taxableAmount: lineTotal,
      gstTotal: ad.gstAmount || 0,
      grandTotal: ad.grandTotalWithGst || lineTotal
    };
  } else if (order.items?.length > 0) {
    invoiceData.items = order.items.map(item => ({
      name: item.name || item.productId?.name || 'Item',
      sku: item.sku || item.productId?.sku || '',
      hsnCode: item.productId?.pricing?.hsnCode || item.hsnCode || '',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount || 0,
      taxableAmount: item.taxableAmount,
      gstRate: item.gstRate,
      gstAmount: item.gstAmount,
      totalAmount: item.totalAmount
    }));
    invoiceData.totals = {
      subtotal: order.totals.subtotal,
      totalDiscount: order.totals.totalDiscount || 0,
      taxableAmount: order.totals.taxableAmount,
      gstTotal: order.totals.gstTotal,
      grandTotal: order.totals.grandTotal
    };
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
      branchName: '',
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

  // Shipping address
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

  if (order.customerId) invoiceData.customerId = order.customerId;
  if (order.branchId) invoiceData.branchId = order.branchId;

  const invoice = new Invoice(invoiceData);
  if (resolvedVendorId) invoice.vendorId = resolvedVendorId;

  await invoice.save();

  // Attach to payment cycle
  try {
    const { attachInvoiceToCycle } = require('../controllers/paymentCycleController');
    await attachInvoiceToCycle(invoice);
  } catch (cycleErr) {
    console.error('PaymentCycle attach failed (non-fatal):', cycleErr.message);
  }

  // Link invoice to ClientPayment record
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

  console.log(`Auto-generated invoice ${invoice.invoiceNumber} for order ${order.orderNumber}`);
  return invoice;
}

module.exports = { generateInvoiceForOrder };
