const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  const Invoice = require('../src/models/Invoice');
  const Order = require('../src/models/Order');
  const DeliveryChallan = require('../src/models/DeliveryChallan');
  const VendorOrder = require('../src/models/VendorOrder');
  const Vendor = require('../src/models/Vendor');

  const inv = await Invoice.findOne({ invoiceNumber: 'INV-2026-TNXT-00000194' });
  if (!inv) { console.log('Invoice not found'); process.exit(1); }

  console.log('\n=== INVOICE PLATFORM ITEMS ===');
  inv.items.forEach(i => console.log(` ${i.name} | qty:${i.quantity} | unitPrice:${i.unitPrice} | gstRate:${i.gstRate}`));

  console.log('\n=== OCR LINE ITEMS ===');
  (inv.supplierInvoiceRaw?.line_items || []).forEach(i =>
    console.log(` ${i.name} | qty:${i.quantity} | unit_price:${i.unit_price} | tax_rate:${i.tax_rate} | amount:${i.amount}`)
  );
  console.log('OCR vendor_gstin:', inv.supplierInvoiceRaw?.vendor_gstin);
  console.log('OCR total_amount:', inv.supplierInvoiceRaw?.total_amount);

  console.log('\norderId:', inv.orderId, '| vendorOrderId:', inv.vendorOrderId, '| vendorId:', inv.vendorId);

  const vo = await VendorOrder.findById(inv.vendorOrderId);
  console.log('\n=== VENDOR ORDER ===');
  console.log('vendorOrderNumber:', vo?.vendorOrderNumber, '| orderId:', vo?.orderId);

  const orderId = vo?.orderId || inv.orderId;
  const order = await Order.findById(orderId);
  console.log('\n=== ORDER ITEMS ===');
  (order?.items || []).forEach(i => console.log(` ${i.name} | qty:${i.quantity} | unitPrice:${i.unitPrice} | gstRate:${i.gstRate}`));
  console.log('order grandTotal:', order?.totals?.grandTotal);

  const challans = await DeliveryChallan.find({ orderId: order?._id });
  console.log('\n=== CHALLANS ===', challans.length, 'found');
  challans.forEach(c => {
    console.log('vendorDetails.gstin:', c.vendorDetails?.gstin);
    (c.items || []).forEach(i => console.log(` ${i.itemName} | qty:${i.quantity}`));
  });

  const vendor = await Vendor.findById(inv.vendorId);
  console.log('\n=== VENDOR ===');
  console.log('name:', vendor?.name, '| gstin:', vendor?.gstin || vendor?.gstNumber || vendor?.taxId || 'N/A');

  process.exit(0);
});
