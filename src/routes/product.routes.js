const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/multer');
const { uploadToS3 } = require('../services/s3Storage');
const { assignToAllCustomers } = require('../controllers/productController');
const Product = require('../models/Product');

const router = express.Router();

router.post(
  '/',
  authenticate,
  authorize(['super_admin']),
  upload.array('images', 5),
  async (req, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'At least one image is required' });
      }

      const uploadResults = await Promise.all(req.files.map(file => uploadToS3(file, 'products')));
      const imageUrls = uploadResults.map(r => r.url);

      const product = await Product.create({
        name: req.body.name,
        categoryId: req.body.category,
        brand: req.body.brand,
        description: req.body.description,
        pricing: {
          basePrice: Number(req.body.basePrice),
          mrp: Number(req.body.mrp),
          gstRate: Number(req.body.gstRate),
          hsnCode: req.body.hsnCode
        },
        inventory: {
          unit: req.body.unit,
          packSize: req.body.packSize,
          packLabel: req.body.packLabel,
          packUom: req.body.packUom,
          minOrderQty: Number(req.body.minOrderQty)
        },
        images: imageUrls.map((url, i) => ({ url, alt: req.body.name, isPrimary: i === 0 }))
      });

      await assignToAllCustomers(product._id, product.pricing.basePrice);

      res.status(201).json({ success: true, product });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  }
);

module.exports = router;
