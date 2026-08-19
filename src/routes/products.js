const express = require('express');
const {
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  deleteProductImage,
  searchProducts,
  bulkUpload,
  excelBulkUpload,
  downloadTemplate,
  getProductClientCounts,
  getProductClients,
  assignProductToClients,
  unassignProductFromClients,
  bulkVisibilityTemplate,
  bulkVisibilityUpload
} = require('../controllers/productController');
const { authenticate, authorize, hidePricingForBranchAdmin } = require('../middleware/auth');
const { upload } = require('../services/s3Storage');
const multer = require('multer');
const excelUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const { USER_ROLES } = require('../config/constants');
const productImageRoute = require('./product.routes');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Apply pricing filter middleware to all product routes
router.use(hidePricingForBranchAdmin);

// POST / — multipart product creation with image upload (handled by product.routes.js)
router.use('/', productImageRoute);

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

// Bulk visibility template download
router.get('/bulk-visibility-template',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  bulkVisibilityTemplate
);

// Bulk visibility upload
router.post('/bulk-visibility-upload',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  excelUpload.single('file'),
  bulkVisibilityUpload
);

// Image upload via presigned URL (CloudFront/Lambda flow)
const imageRoutes = require('./images');
router.use('/:productId/images-v2', imageRoutes);

// Bulk operations
router.post('/bulk-upload',
  authorize([USER_ROLES.SUPER_ADMIN]),
  bulkUpload
);

// Batch client counts — must be BEFORE /:id routes
router.get('/client-counts',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getProductClientCounts
);

// Parameterized routes AFTER static routes
router.get('/:id', getProduct);

router.get('/:id/clients',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  getProductClients
);

router.post('/:id/clients',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  assignProductToClients
);

router.delete('/:id/clients',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  unassignProductFromClients
);

router.put('/:id',
  authorize([USER_ROLES.SUPER_ADMIN]),
  updateProduct
);

router.delete('/:id',
  authorize([USER_ROLES.SUPER_ADMIN]),
  deleteProduct
);

// Image upload to existing product
router.post('/:id/images',
  authorize([USER_ROLES.SUPER_ADMIN]),
  upload.array('images', 5),
  uploadProductImages
);

// Delete image
router.delete('/:id/images/:imageIndex',
  authorize([USER_ROLES.SUPER_ADMIN]),
  deleteProductImage
);

module.exports = router;
