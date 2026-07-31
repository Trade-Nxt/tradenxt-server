const mongoose = require('mongoose');

mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  console.log('Connected');

  const Invoice = require('./src/models/Invoice');
  const Order = require('./src/models/Order');
  const ClientPayment = require('./src/models/ClientPayment');
  const { createPaymentForConsolidatedInvoice } = require('./src/services/paymentService');

  // Step 1: Fix invoice items that are missing productId
  const invoices = await Invoice.find({ invoiceType: 'consolidated', isVendorInvoice: { $ne: true } });
  console.log('Fixing productId on', invoices.length, 'consolidated invoices...');

  for (const inv of invoices) {
    if (!inv.orderIds?.length) continue;

    // Build a map of product name/sku -> productId from the actual orders
    const orders = await Order.find({ _id: { $in: inv.orderIds } }).select('items').lean();
    const productMap = {}; // name -> productId, sku -> productId
    for (const o of orders) {
      for (const item of (o.items || [])) {
        const pid = item.productId?._id || item.productId;
        if (!pid) continue;
        if (item.name) productMap[item.name] = pid;
        if (item.sku) productMap[item.sku] = pid;
      }
    }

    let changed = false;
    for (const item of inv.items) {
      if (!item.productId) {
        const pid = productMap[item.name] || productMap[item.sku];
        if (pid) { item.productId = pid; changed = true; }
      }
    }
    if (changed) await inv.save();
  }
  console.log('Invoice items fixed.');

  // Step 2: Recalculate all non-paid client payments
  const payments = await ClientPayment.find({ status: { $ne: 'paid' } }).lean();
  console.log('Recalculating', payments.length, 'non-paid client payments...');

  for (const p of payments) {
    const invoice = await Invoice.findById(p.consolidatedInvoiceId).lean();
    if (!invoice) { console.log('SKIP - no invoice for', p.paymentNumber); continue; }
    await ClientPayment.findByIdAndDelete(p._id);
    const r = await createPaymentForConsolidatedInvoice(invoice);
    if (r) {
      console.log(`OK  ${r.paymentNumber} | vendor: ₹${r.vendorPrice} | margin: ₹${r.marginApplied} | total: ₹${r.totalDue}`);
    } else {
      console.log('FAIL for invoice', invoice.invoiceNumber);
    }
  }

  await mongoose.disconnect();
  console.log('Done.');
}).catch(e => { console.error(e.message); process.exit(1); });
