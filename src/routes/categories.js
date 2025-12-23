const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  deleteCategory,
  getLevel1Categories,
  getLevel2Categories,
  getLevel3Categories,
  getCategoryByHSN,
  getCategoryHierarchy
} = require('../controllers/categoryController');

router.use(authenticate);

router.get('/hierarchy', getCategoryHierarchy);
router.get('/level1', getLevel1Categories);
router.get('/level2/:level1', getLevel2Categories);
router.get('/level3/:level1/:level2', getLevel3Categories);
router.get('/hsn/:hsnCode', getCategoryByHSN);

router.post('/', createCategory);
router.get('/', getCategories);
router.get('/:id', getCategory);
router.put('/:id', updateCategory);
router.delete('/:id', deleteCategory);

module.exports = router;
