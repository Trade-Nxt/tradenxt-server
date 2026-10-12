const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { parseBill, parseAndAttach } = require('../controllers/billParserController');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only JPEG, PNG, WEBP, and PDF files are allowed.'));
  }
});

// POST /api/v1/bill-parser/parse
router.post('/parse', authenticate, upload.single('file'), parseBill);

// POST /api/v1/bill-parser/parse-and-attach/:invoiceId  (body: { language: 'en'|'hi' })
router.post('/parse-and-attach/:invoiceId', authenticate, upload.single('file'), parseAndAttach);

// Multer error handler — catches file type/size rejections and returns 400 instead of 500
router.use((err, req, res, next) => {
  if (err && (err.code === 'LIMIT_FILE_SIZE' || err.message?.includes('Only'))) {
    return res.status(400).json({ success: false, message: err.message });
  }
  next(err);
});

module.exports = router;
