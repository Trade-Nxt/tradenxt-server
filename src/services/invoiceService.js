const Invoice = require('../models/Invoice');
const DeliveryChallan = require('../models/DeliveryChallan');
const Order = require('../models/Order');
const Customer = require('../models/Customer');

async function generateCombinedInvoice({ challanIds, paymentTerms, notes, billingPeriod, generatedBy }) {
  // 1. Fetch all selected challans
  const challans = await DeliveryChallan.find({
    _id: { $in: challanIds },
    status: 'generated',
    $or: [{ invoiceStatus: 'uninvoiced' }, { invoiceStatus: { $exists: false } }]
  });

  // 2. Validate count
  if (challans.length === 0) {
    throw new Error('No valid uninvoiced challans found for the provided IDs');
  }
  if (challans.length !== challanIds.length) {
    throw new Error('One or more challans are already invoiced or cancelled');
  }

  // 3. Validate all challans belong to same branch
  const branchIds = [...new Set(challans.map(c => c.branchId?.toString()).filter(Boolean))];
  if (branchIds.length > 1) {
    throw new Error('All selected challans must belong to the same branch');
  }
  const branchId = branchIds[0] || null;

  // 4. Fetch branch for billing address
  let branch = null;
  if (branchId) {
    branch = await Customer.findById(branchId).select('name gstTradeName companyName billToAddress gstin');
  }

  // 5. Build items array grouped by DC — with pricing from linked orders
  // Build a map of orderId → order for quick lookup
  const orderIds = challans.map(c => c.orderId);
  const orders = await Order.find({ _id: { $in: orderIds } }).select('totals adhocDetails items orderType');
  const orderMap = {};
  for (const o of orders) orderMap[o._id.toString()] = o;

  const allItems = [];
  let totalAmount = 0;

  for (const challan of challans) {
    const order = orderMap[challan.orderId?.toString()];

    if (order?.orderType === 'adhoc' && order.adhocDetails?.quotedPrice) {
      const ad = order.adhocDetails;
      const lineTotal = ad.quotedPrice * ad.quantity;
      allItems.push({
        name:          ad.itemName,
        sku:           ad.hsnCode || '',
        quantity:      ad.quantity,
        unitPrice:     ad.quotedPrice,
        discountAmount: 0,
        taxableAmount: lineTotal,
        gstRate:       ad.gstPercentage || 0,
        gstAmount:     ad.gstAmount || 0,
        totalAmount:   ad.grandTotalWithGst || lineTotal,
        challanNumber: challan.challanNumber
      });
      totalAmount += ad.grandTotalWithGst || lineTotal;
    } else if (order?.items?.length > 0) {
      // Catalogue order — match challan items to order items by name
      for (const challanItem of challan.items) {
        const orderItem = order.items.find(
          i => (i.name || '').toLowerCase() === (challanItem.itemName || '').toLowerCase()
        ) || order.items[0]; // fallback to first item if no name match
        allItems.push({
          name:          challanItem.itemName,
          sku:           challanItem.hsnCode || orderItem?.sku || '',
          quantity:      challanItem.quantity,
          unitPrice:     orderItem?.unitPrice || 0,
          discountAmount: orderItem?.discountAmount || 0,
          taxableAmount: orderItem?.taxableAmount || 0,
          gstRate:       orderItem?.gstRate || 0,
          gstAmount:     orderItem?.gstAmount || 0,
          totalAmount:   orderItem?.totalAmount || 0,
          challanNumber: challan.challanNumber
        });
        totalAmount += orderItem?.totalAmount || 0;
      }
    } else {
      // No order found — add items without pricing
      for (const challanItem of challan.items) {
        allItems.push({
          name:          challanItem.itemName,
          sku:           challanItem.hsnCode || '',
          quantity:      challanItem.quantity,
          unitPrice:     0,
          discountAmount: 0,
          taxableAmount: 0,
          gstRate:       0,
          gstAmount:     0,
          totalAmount:   0,
          challanNumber: challan.challanNumber
        });
      }
    }
  }

  // 7. Calculate due date
  const termDays = parseInt(paymentTerms.replace('Net ', '')) || 30;
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + termDays);

  // 8. Build billing address snapshot
  const billingAddress = {
    branchName:   branch?.gstTradeName || branch?.name || branch?.companyName || '',
    addressLine1: branch?.billToAddress?.addressLine1 || '',
    addressLine2: branch?.billToAddress?.addressLine2 || '',
    city:         branch?.billToAddress?.city || '',
    state:        branch?.billToAddress?.state || '',
    pincode:      branch?.billToAddress?.pincode || '',
    country:      branch?.billToAddress?.country || 'India',
    gstin:        branch?.gstin || '',
    gstTradeName: branch?.gstTradeName || ''
  };

  // 9. Build challans reference array
  const challanRefs = challans.map(c => ({
    challanId:     c._id,
    challanNumber: c.challanNumber,
    challanDate:   c.challanDate,
    orderId:       c.orderId
  }));

  // 10. Create the combined invoice
  const invoice = await Invoice.create({
    invoiceType:   'combined',
    challans:      challanRefs,
    branchId,
    billingAddress,
    billingPeriod: {
      startDate: billingPeriod?.startDate || null,
      endDate:   billingPeriod?.endDate   || null
    },
    amount:       totalAmount,
    paymentTerms,
    dueDate,
    invoiceDate:  new Date(),
    status:       'sent',
    items:        allItems,
    notes:        notes || '',
    generatedBy
  });

  // 11. Mark all challans as invoiced
  await DeliveryChallan.updateMany(
    { _id: { $in: challanIds } },
    { $set: { invoiceStatus: 'invoiced', invoiceId: invoice._id, invoicedAt: new Date() } }
  );

  return invoice;
}

module.exports = { generateCombinedInvoice };
