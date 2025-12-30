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
  bulkUpload
} = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../services/azureStorage');
const { validate, productCreateSchema } = require('../middleware/validation');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Product CRUD
router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  validate(productCreateSchema),
  createProduct
);

router.get('/', getProducts);

router.get('/search', searchProducts);

router.get('/:id', getProduct);

router.put('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  updateProduct
);

router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  deleteProduct
);

// Image upload
router.post('/:id/images', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  upload.array('images', 10),
  uploadProductImages
);

// Delete image
router.delete('/:id/images/:imageIndex', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  deleteProductImage
);

// Bulk operations
router.post('/bulk-upload', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  bulkUpload
);

module.exports = router;