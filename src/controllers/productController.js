const Product = require('../models/Product');
const Category = require('../models/Category');
const { uploadToAzure } = require('../services/azureStorage');

const createProduct = async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();

    const populatedProduct = await Product.findById(product._id)
      .populate('categoryId', 'name code path');

    res.status(201).json({
      message: 'Product created successfully',
      product: populatedProduct
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const getProducts = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      categoryId, 
      brand, 
      stockStatus,
      minPrice,
      maxPrice,
      tags
    } = req.query;

    const query = { isActive: true };

    if (search) {
      query.$text = { $search: search };
    }

    if (categoryId) query.categoryId = categoryId;
    if (brand) query.brand = { $regex: brand, $options: 'i' };
    if (stockStatus) query['inventory.stockStatus'] = stockStatus;
    
    if (minPrice || maxPrice) {
      query['pricing.basePrice'] = {};
      if (minPrice) query['pricing.basePrice'].$gte = parseFloat(minPrice);
      if (maxPrice) query['pricing.basePrice'].$lte = parseFloat(maxPrice);
    }

    if (tags) {
      const tagArray = tags.split(',');
      query.tags = { $in: tagArray };
    }

    const products = await Product.find(query)
      .populate('categoryId', 'name code path')
      .select('-specifications') // Exclude detailed specs for list view
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Product.countDocuments(query);

    res.json({
      products,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('categoryId', 'name code path');

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ product });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('categoryId', 'name code path');

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({
      message: 'Product updated successfully',
      product
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    product.isActive = false;
    await product.save();

    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const uploadProductImages = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No images uploaded' });
    }

    if (req.files.length > 10) {
      return res.status(400).json({ error: 'Maximum 10 images allowed' });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const uploadPromises = req.files.map(async (file, index) => {
      const uploadResult = await uploadToAzure(file, `products/${product.sku || product._id}`);
      return {
        url: uploadResult.url,
        alt: `${product.name} - Image ${product.images.length + index + 1}`,
        isPrimary: index === 0 && product.images.length === 0
      };
    });

    const newImages = await Promise.all(uploadPromises);
    product.images.push(...newImages);
    
    // Limit to 10 images total
    if (product.images.length > 10) {
      product.images = product.images.slice(0, 10);
    }
    
    await product.save();

    res.json({
      message: 'Images uploaded successfully',
      images: product.images
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteProductImage = async (req, res) => {
  try {
    const { id, imageIndex } = req.params;
    
    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    if (imageIndex < 0 || imageIndex >= product.images.length) {
      return res.status(400).json({ error: 'Invalid image index' });
    }

    product.images.splice(imageIndex, 1);
    await product.save();

    res.json({
      message: 'Image deleted successfully',
      images: product.images
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const searchProducts = async (req, res) => {
  try {
    const { q, categoryId, limit = 10 } = req.query;
    
    if (!q) {
      return res.status(400).json({ error: 'Search query required' });
    }

    const query = {
      isActive: true,
      $text: { $search: q }
    };

    if (categoryId) query.categoryId = categoryId;

    const products = await Product.find(query)
      .populate('categoryId', 'name')
      .select('sku name shortDescription pricing.basePrice inventory.unit')
      .limit(parseInt(limit))
      .sort({ score: { $meta: 'textScore' } });

    res.json({ products });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const bulkUpload = async (req, res) => {
  try {
    const { products } = req.body;
    
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ error: 'Products array required' });
    }

    const results = {
      success: [],
      errors: []
    };

    for (let i = 0; i < products.length; i++) {
      try {
        const product = new Product(products[i]);
        await product.save();
        results.success.push({ row: i + 1, sku: product.sku });
      } catch (error) {
        results.errors.push({ 
          row: i + 1, 
          error: error.message,
          data: products[i]
        });
      }
    }

    res.json({
      message: 'Bulk upload completed',
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  deleteProductImage,
  searchProducts,
  bulkUpload
};