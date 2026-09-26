const { parseBillImage, parseBillPdf, calculateAccuracy, parseAndAttachToInvoice } = require('../services/billParserService');

const parseBill = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const { mimetype, buffer, originalname } = req.file;
    const isPdf = mimetype === 'application/pdf' || originalname.toLowerCase().endsWith('.pdf');

    const data = isPdf
      ? await parseBillPdf(buffer)
      : await parseBillImage(buffer, mimetype);

    if (!data) {
      return res.status(422).json({ error: 'Could not extract data from the file.' });
    }

    const accuracy = calculateAccuracy(data);
    res.json({ success: true, data, accuracy });
  } catch (err) {
    res.status(500).json({ error: 'Failed to parse bill.', details: err.message });
  }
};

const parseAndAttach = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const { invoiceId } = req.params;
    const result = await parseAndAttachToInvoice(invoiceId, req.file);
    res.json({ success: true, data: result.parsed, accuracy: result.accuracy, fileUrl: result.fileUrl });
  } catch (err) {
    console.error('parseAndAttach error:', err);
    res.status(err.status || 500).json({ success: false, message: err.message || 'Failed to parse and attach invoice' });
  }
};

module.exports = { parseBill, parseAndAttach };
