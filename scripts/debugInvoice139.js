const mongoose = require('mongoose');

mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  const Invoice = require('../src/models/Invoice');
  const { performThreeWayMatch } = require('../src/services/threeWayMatchService');

  const inv = await Invoice.findOne({ invoiceNumber: 'INV-2026-TNXT-00000139' });
  if (!inv) { console.log('Not found'); process.exit(1); }

  console.log('OCR items:', (inv.supplierInvoiceRaw?.line_items || []).map(i => i.name));
  console.log('Platform items:', inv.items.map(i => i.name));

  const result = await performThreeWayMatch(inv._id);
  console.log(`\nstatus=${result.status} score=${result.matchScore}%`);
  console.log('flags:', result.flags.map(f => `${f.code}${f.itemName ? ' · ' + f.itemName : ''}`));
  console.log('lines:', result.lineResults.map(l => `${l.itemName} → ${l.lineStatus}`));

  process.exit(0);
});
