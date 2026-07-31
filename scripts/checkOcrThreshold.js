const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/tradenxt').then(async () => {
  const Invoice = require('../src/models/Invoice');
  const MatchConfig = require('../src/models/MatchConfig');

  const numbers = ['INV-2026-TNXT-00000188', 'INV-2026-TNXT-00000194'];
  for (const num of numbers) {
    const inv = await Invoice.findOne({ invoiceNumber: num });
    console.log(`${num}: score=${inv.supplierInvoiceAccuracy?.score} tier=${inv.supplierInvoiceAccuracy?.tier}`);
  }

  const configs = await MatchConfig.find({});
  console.log('\nMatchConfig count:', configs.length);
  if (configs.length) console.log('ocrConfidenceThreshold:', configs[0].ocrConfidenceThreshold);
  else console.log('No MatchConfig — using default threshold: 0.85 (85%)');

  process.exit(0);
});
