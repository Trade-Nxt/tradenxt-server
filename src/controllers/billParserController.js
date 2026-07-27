const { parseBillImage, parseBillPdf, calculateAccuracy } = require('../services/billParserService');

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

module.exports = { parseBill };
