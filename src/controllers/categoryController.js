const Category = require('../models/Category');
const Product = require('../models/Product');

const createCategory = async (req, res) => {
  try {
    const category = new Category(req.body);
    await category.save();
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

module.exports = {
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
};
