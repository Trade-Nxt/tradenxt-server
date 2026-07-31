const mongoose = require('mongoose');

mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  const Invoice = require('../src/models/Invoice');
  const { performThreeWayMatch } = require('../src/services/threeWayMatchService');

  const numbers = ['INV-2026-TNXT-00000188', 'INV-2026-TNXT-00000194'];

  for (const num of numbers) {
    const inv = await Invoice.findOne({ invoiceNumber: num });
    if (!inv) { console.log(num, '— not found'); continue; }

    if (!inv.supplierInvoiceFileUrl) {
      inv.supplierInvoiceFileUrl = 'local://placeholder-uploaded';
      inv.supplierInvoiceUploadedAt = new Date();
      await inv.save();
      console.log(num, '— set placeholder fileUrl');
    }

    const result = await performThreeWayMatch(inv._id);
    console.log(`${num}: status=${result.status} score=${result.matchScore}% flags=${result.flags.map(f => f.code).join(', ') || 'none'}`);
  }

  process.exit(0);
});
