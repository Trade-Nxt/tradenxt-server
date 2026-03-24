const express = require('express');
const {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  deleteProductImage,
  searchProducts,
  bulkUpload,
  excelBulkUpload,
  downloadTemplate
} = require('../controllers/productController');
const { authenticate, authorize, hidePricingForBranchAdmin } = require('../middleware/auth');
const { upload } = require('../services/azureStorage');
const multer = require('multer');
const excelUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const { validate, productCreateSchema } = require('../middleware/validation');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Apply pricing filter middleware to all product routes
router.use(hidePricingForBranchAdmin);

// Product CRUD
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  validate(productCreateSchema),
  createProduct
);

router.get('/', getProducts);

router.get('/search', searchProducts);

// Excel bulk upload — must be BEFORE /:id routes
router.post('/excel-upload',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  excelUpload.single('file'),
  excelBulkUpload
);

// Download Excel template — must be BEFORE /:id routes
router.get('/excel-template',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  downloadTemplate
);

// Bulk operations
router.post('/bulk-upload', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  bulkUpload
);

// Parameterized routes AFTER static routes
router.get('/:id', getProduct);

router.put('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  updateProduct
);

router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  deleteProduct
);

// Image upload
router.post('/:id/images', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  upload.array('images', 10),
  uploadProductImages
);

// Delete image
router.delete('/:id/images/:imageIndex', 
  authorize([USER_ROLES.SUPER_ADMIN]),
  deleteProductImage
);

module.exports = router;
