const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  const Invoice = require('../src/models/Invoice');
  const Order = require('../src/models/Order');

  const inv = await Invoice.findOne({ invoiceNumber: 'INV-2026-TNXT-00000188' });
  if (!inv) { console.log('Not found'); process.exit(1); }

  console.log('\n=== PLATFORM INVOICE ITEMS ===');
  inv.items.forEach(i => console.log(` ${i.name} | unitPrice:${i.unitPrice} | qty:${i.quantity}`));

  console.log('\n=== OCR LINE ITEMS ===');
  (inv.supplierInvoiceRaw?.line_items || []).forEach(i =>
    console.log(` ${i.name} | unit_price:${i.unit_price} | qty:${i.quantity} | tax_rate:${i.tax_rate}`)
  );
  console.log('OCR vendor_gstin:', inv.supplierInvoiceRaw?.vendor_gstin);
  console.log('isVendorInvoice:', inv.isVendorInvoice);

  const orderId = inv.orderId;
  const order = await Order.findById(orderId);
  console.log('\n=== ORDER ITEMS ===');
  (order?.items || []).forEach(i => console.log(` ${i.name} | unitPrice:${i.unitPrice} | qty:${i.quantity}`));

  console.log('\n=== 3WM STATUS ===');
  console.log('status:', inv.threeWayMatch?.status);
  console.log('matchScore:', inv.threeWayMatch?.matchScore);
  console.log('matchedAt:', inv.threeWayMatch?.matchedAt);
  console.log('flags:', JSON.stringify(inv.threeWayMatch?.flags?.map(f => f.code)));

  process.exit(0);
});
