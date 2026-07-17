const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  deleteCategory,
  bulkDeleteCategories,
  getLevel1Categories,
  getLevel2Categories,
  getLevel3Categories,
  getCategoryByHSN,
  getCategoryHierarchy,
  excelCategoryUpload,
  downloadCategoryTemplate
} = require('../controllers/categoryController');
const multer = require('multer');
const excelUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Public endpoints — no auth required (used by vendor self-onboarding)
router.get('/public', getCategories);

router.use(authenticate);

router.get('/hierarchy', getCategoryHierarchy);
router.get('/level1', getLevel1Categories);
router.get('/level2/:level1', getLevel2Categories);
router.get('/level3/:level1/:level2', getLevel3Categories);
router.get('/hsn/:hsnCode', getCategoryByHSN);

// Excel bulk upload & template — BEFORE /:id routes
router.post('/excel-upload',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  excelUpload.single('file'),
  excelCategoryUpload
);

router.get('/excel-template',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.CENTRAL_ADMIN]),
  downloadCategoryTemplate
);

router.post('/bulk-delete',
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  bulkDeleteCategories
);

router.post('/', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  createCategory
);
router.get('/', getCategories);
router.get('/:id', getCategory);
router.put('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  updateCategory
);
router.delete('/:id', 
  authorize([USER_ROLES.SUPER_ADMIN, USER_ROLES.OPS_ADMIN]),
  deleteCategory
);

module.exports = router;
