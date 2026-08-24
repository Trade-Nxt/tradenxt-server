const Category = require('../models/Category');
const Product = require('../models/Product');
const VendorMapping = require('../models/VendorMapping');
const XLSX = require('xlsx');

// Add new category IDs to all active vendor mappings
const addCategoriesToAllMappings = async (categoryIds) => {
  if (!categoryIds.length) return;
  await VendorMapping.updateMany(
    { isActive: true },
    { $addToSet: { categories: { $each: categoryIds.map(id => ({ categoryId: id, isActive: true })) } } }
  );
};

const createCategory = async (req, res) => {
  try {
    const category = new Category(req.body);
    await category.save();

    // Auto-add to all vendor mappings
    try { await addCategoriesToAllMappings([category._id]); } catch (e) { console.error('[Category] Failed to update vendor mappings:', e.message); }

    res.status(201).json({ message: 'Category created successfully', category });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const getCategories = async (req, res) => {
  try {
    const { page = 1, limit = 100, search, level1, level2, level3 } = req.query;
    const query = { isActive: true };

    if (search) {
      query.$or = [
        { categoryId: { $regex: search, $options: 'i' } },
        { level1MainCategory: { $regex: search, $options: 'i' } },
        { level2SubCategory: { $regex: search, $options: 'i' } },
        { level3ProductType: { $regex: search, $options: 'i' } },
        { hsnCode: { $regex: search, $options: 'i' } }
      ];
    }

    if (level1) query.level1MainCategory = level1;
    if (level2) query.level2SubCategory = level2;
    if (level3) query.level3ProductType = level3;

    const categories = await Category.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ categoryId: 1 });

    const total = await Category.countDocuments(query);

    res.json({
      data: {
        categories,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateCategory = async (req, res) => {
  try {
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json({ message: 'Category updated successfully', category });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const bulkDeleteCategories = async (req, res) => {
  try {
    const { categoryIds } = req.body;
    if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
      return res.status(400).json({ error: 'categoryIds array is required' });
    }

    const categoriesWithProducts = await Product.aggregate([
      { $match: { category: { $in: categoryIds.map(id => require('mongoose').Types.ObjectId.createFromHexString(id)) } } },
      { $group: { _id: '$category' } }
    ]);
    const blockedIds = new Set(categoriesWithProducts.map(c => c._id.toString()));

    const toDelete = categoryIds.filter(id => !blockedIds.has(id));
    const skipped = categoryIds.filter(id => blockedIds.has(id));

    let deletedCount = 0;
    if (toDelete.length > 0) {
      const result = await Category.deleteMany({ _id: { $in: toDelete } });
      deletedCount = result.deletedCount;
    }

    res.json({
      message: `${deletedCount} categories deleted, ${skipped.length} skipped (have associated products)`,
      deletedCount,
      skipped
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const productCount = await Product.countDocuments({ category: req.params.id });
    if (productCount > 0) {
      return res.status(400).json({ error: `Cannot delete category. ${productCount} products are associated with it.` });
    }

    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getLevel1Categories = async (req, res) => {
  try {
    const categories = await Category.distinct('level1MainCategory', { isActive: true });
    res.json({ categories: categories.sort() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getLevel2Categories = async (req, res) => {
  try {
    const { level1 } = req.params;
    const categories = await Category.distinct('level2SubCategory', { 
      level1MainCategory: level1,
      isActive: true 
    });
    res.json({ categories: categories.sort() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getLevel3Categories = async (req, res) => {
  try {
    const { level1, level2 } = req.params;
    const categories = await Category.find({ 
      level1MainCategory: level1,
      level2SubCategory: level2,
      isActive: true 
    }).select('level3ProductType categoryId hsnCode');
    res.json({ categories });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCategoryByHSN = async (req, res) => {
  try {
    const { hsnCode } = req.params;
    const category = await Category.findOne({ hsnCode, isActive: true });
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCategoryHierarchy = async (req, res) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ categoryId: 1 });
    
    const hierarchy = {};
    categories.forEach(cat => {
      if (!hierarchy[cat.level1MainCategory]) {
        hierarchy[cat.level1MainCategory] = {};
      }
      if (!hierarchy[cat.level1MainCategory][cat.level2SubCategory]) {
        hierarchy[cat.level1MainCategory][cat.level2SubCategory] = [];
      }
      hierarchy[cat.level1MainCategory][cat.level2SubCategory].push({
        _id: cat._id,
        categoryId: cat.categoryId,
        level3ProductType: cat.level3ProductType,
        hsnCode: cat.hsnCode
      });
    });

    res.json({ hierarchy });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const CATEGORY_TEMPLATE_COLUMNS = ['Category ID', 'Main Category', 'Sub Category', 'Product Type', 'HSN Code', 'Is Active'];

// Normalize categoryId: XX-001 → XX-0001, XX-0001 stays as-is
const normalizeCategoryId = (id) => {
  const match = String(id).trim().toUpperCase().match(/^([A-Z]{2})-(\d+)$/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(8, '0')}`;
};

const excelCategoryUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Please upload an .xlsx file.' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rows.length === 0) {
      return res.status(400).json({ error: 'Excel file is empty.' });
    }

    // Detect column names dynamically to handle both file formats
    const cols = Object.keys(rows[0]);
    const colMap = {
      categoryId: cols.find(c => /category.?id/i.test(c)),
      level1: cols.find(c => /main.?category/i.test(c)),
      level2: cols.find(c => /sub.?category/i.test(c)),
      level3: cols.find(c => /product.?type/i.test(c)),
      hsnCode: cols.find(c => /hsn/i.test(c))
    };

    const missingCols = Object.entries(colMap).filter(([, v]) => !v).map(([k]) => k);
    if (missingCols.length > 0) {
      return res.status(400).json({ error: `Could not detect required columns: ${missingCols.join(', ')}. Expected columns: Category ID, Main Category, Sub Category, Product Type, HSN Code` });
    }

    // Pre-load existing categoryIds for duplicate check
    const existing = new Set((await Category.find().select('categoryId').lean()).map(c => c.categoryId));

    const results = { success: [], errors: [], skipped: [] };
    const newCategoryIds = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const rawId = row[colMap.categoryId];
      const level1 = String(row[colMap.level1] || '').trim();
      const level2 = String(row[colMap.level2] || '').trim();
      const level3 = String(row[colMap.level3] || '').trim();
      const rawHsn = String(row[colMap.hsnCode] || '').trim();

      if (!rawId || !level1 || !level2 || !level3 || !rawHsn) {
        results.errors.push({ row: rowNum, error: 'Missing required fields (Category ID, Main Category, Sub Category, Product Type, HSN Code)', data: row });
        continue;
      }

      const categoryId = normalizeCategoryId(rawId);
      if (!categoryId) {
        results.errors.push({ row: rowNum, error: `Invalid Category ID format "${rawId}". Expected format: XX-00000001 or XX-0001`, data: row });
        continue;
      }

      // Skip duplicates
      if (existing.has(categoryId)) {
        results.skipped.push({ row: rowNum, categoryId, reason: 'Already exists' });
        continue;
      }

      // Pad HSN code to 8 digits
      const hsnCode = rawHsn.replace(/\D/g, '').padStart(8, '0');
      if (!/^\d{8}$/.test(hsnCode)) {
        results.errors.push({ row: rowNum, error: `Invalid HSN Code "${rawHsn}"`, data: row });
        continue;
      }

      const isActive = row['Is Active'] !== undefined && row['Is Active'] !== '' ? String(row['Is Active']).toLowerCase() !== 'false' && row['Is Active'] !== '0' : true;

      try {
        const category = new Category({ categoryId, level1MainCategory: level1, level2SubCategory: level2, level3ProductType: level3, hsnCode, isActive });
        await category.save();
        existing.add(categoryId);
        newCategoryIds.push(category._id);
        results.success.push({ row: rowNum, categoryId, path: `${level1} > ${level2} > ${level3}` });
      } catch (err) {
        results.errors.push({ row: rowNum, error: err.message, data: row });
      }
    }

    // Auto-add all new categories to vendor mappings
    try { await addCategoriesToAllMappings(newCategoryIds); } catch (e) { console.error('[Category] Failed to update vendor mappings after bulk upload:', e.message); }

    res.json({
      message: `Category upload completed. ${results.success.length} added, ${results.skipped.length} skipped (duplicates), ${results.errors.length} failed.`,
      totalRows: rows.length,
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const downloadCategoryTemplate = (req, res) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([CATEGORY_TEMPLATE_COLUMNS]);
  XLSX.utils.book_append_sheet(wb, ws, 'Categories');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=category_upload_template.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
};

module.exports = {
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
};
