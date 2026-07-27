const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { parseBill } = require('../controllers/billParserController');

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
// Accessible to all authenticated users (admin, web, vendor portals)
router.post('/parse', authenticate, upload.single('file'), parseBill);

module.exports = router;
