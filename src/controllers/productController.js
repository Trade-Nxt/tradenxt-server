const Product = require('../models/Product');
const Category = require('../models/Category');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const Customer = require('../models/Customer');
const { uploadToS3 } = require('../services/s3Storage');
const XLSX = require('xlsx');

const resolveImageUrl = (url) => {
  if (!url) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const serverBase = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
  return `${serverBase}${url.startsWith('/') ? '' : '/'}${url}`;
};

const resolveProductImages = (product) => {
  if (product?.images) {
    product.images = product.images.map(img => ({
      ...img,
      url: resolveImageUrl(img.url)
    }));
  }
  return product;
};

// Auto-assign a product to all active customer catalogs
const assignToAllCustomers = async (productId, basePrice) => {
  const customers = await Customer.find({ isActive: true }).select('_id').lean();
  const ops = customers.map(c => ({
    updateOne: {
      filter: { customerId: c._id, productId },
      update: { $setOnInsert: { customerId: c._id, productId, customPrice: basePrice, isActive: true } },
      upsert: true
    }
  }));
  if (ops.length) await CustomerProductCatalog.bulkWrite(ops);
};

const createProduct = async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();

    // Auto-assign to all customer catalogs so it shows on the web app
    await assignToAllCustomers(product._id, product.pricing?.basePrice || 0);

    const populatedProduct = await Product.findById(product._id)
      .populate('categoryId', 'name code path');

    res.status(201).json({
      message: 'Product created successfully',
      product: resolveProductImages(populatedProduct.toObject())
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

    const query = {}; // Dashboard sees all products regardless of isActive

    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      query.$or = [
        { name: searchRegex },
        { sku: searchRegex },
        { brand: searchRegex }
      ];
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
      .populate('categoryId', 'categoryId level1MainCategory level2SubCategory level3ProductType')
      .select('-specifications') // Exclude detailed specs for list view
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 })
      .lean();

    const total = await Product.countDocuments(query);

    res.json({
      products: products.map(resolveProductImages),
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
      .populate('categoryId', 'name code path')
      .lean();

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ product: resolveProductImages(product) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const updateProduct = async (req, res) => {
  try {
    // Flatten nested objects into dot-notation $set paths to avoid overwriting
    // fields not included in the request (e.g. inventory.stockStatus / inStock)
    const flatUpdate = {};
    const body = req.body;

    for (const [key, value] of Object.entries(body)) {
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        for (const [subKey, subValue] of Object.entries(value)) {
          flatUpdate[`${key}.${subKey}`] = subValue;
        }
      } else {
        flatUpdate[key] = value;
      }
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: flatUpdate },
      { new: true, runValidators: true }
    ).populate('categoryId', 'name code path').lean();

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Ensure product is in all customer catalogs
    await assignToAllCustomers(product._id, product.pricing?.basePrice || 0);

    res.json({
      message: 'Product updated successfully',
      product: resolveProductImages(product)
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Also remove from all customer catalogs
    await CustomerProductCatalog.deleteMany({ productId: req.params.id });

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

    if (req.files.length > 5) {
      return res.status(400).json({ error: 'Maximum 5 images allowed' });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const uploadPromises = req.files.map(async (file, index) => {
      const uploadResult = await uploadToS3(file, `products/${product.sku || product._id}`);
      return {
        url: uploadResult.url,
        alt: `${product.name} - Image ${product.images.length + index + 1}`,
        size: uploadResult.size,
        isPrimary: index === 0 && product.images.length === 0
      };
    });

    const newImages = await Promise.all(uploadPromises);
    product.images.push(...newImages);
    
    // Limit to 5 images total
    if (product.images.length > 5) {
      product.images = product.images.slice(0, 5);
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

const REQUIRED_COLUMNS = ['Name', 'Category ID', 'Base Price', 'GST Rate', 'HSN Code', 'Unit'];
const VALID_UNITS = [
  'mg', 'gram', 'kg', 'quintal', 'ton',
  'ml', 'cl', 'liter', 'gallon', 'barrel', 'cubic_meter',
  'mm', 'cm', 'meter', 'foot', 'yard', 'inch', 'sqft', 'sqmeter',
  'piece', 'dozen', 'gross', 'pair', 'set', 'kit',
  'box', 'carton', 'bundle', 'roll', 'bag', 'sack',
  'tin', 'can', 'bottle', 'drum', 'pallet', 'strip', 'pack',
  'kwh', 'unit'
];
const TEMPLATE_COLUMNS = ['Name', 'Category ID', 'Brand', 'Unit', 'Pack Size', 'Pack Label', 'Pack UOM', 'Base Price', 'MRP', 'GST Rate', 'HSN Code', 'Min Order Qty', 'Description', 'Is Active'];

const excelBulkUpload = async (req, res) => {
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

    // Pre-load all categories into a lookup map (categoryId string -> MongoDB _id)
    const allCategories = await Category.find({ isActive: true }).lean();
    const categoryMap = {};
    allCategories.forEach(cat => {
      categoryMap[cat.categoryId] = cat._id;
    });

    const results = { success: [], skipped: [], errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const missing = REQUIRED_COLUMNS.filter(col => !row[col] && row[col] !== 0);
      if (missing.length > 0) {
        results.errors.push({ row: rowNum, error: `Missing required fields: ${missing.join(', ')}`, data: row });
        continue;
      }

      const unit = String(row['Unit']).toLowerCase().trim();
      if (!VALID_UNITS.includes(unit)) {
        results.errors.push({ row: rowNum, error: `Invalid unit "${row['Unit']}". Must be one of: ${VALID_UNITS.join(', ')}`, data: row });
        continue;
      }

      // Resolve category: accept categoryId string (e.g. "IT-0001") or MongoDB ObjectId
      const catInput = String(row['Category ID']).trim().toUpperCase();
      const resolvedCategoryId = categoryMap[catInput] || null;
      if (!resolvedCategoryId) {
        results.errors.push({ row: rowNum, error: `Category "${row['Category ID']}" not found. Use a valid Category ID like IT-0001.`, data: row });
        continue;
      }

      const productName = String(row['Name']).trim();

      // Skip duplicate: same name + same category
      const existing = await Product.findOne({ name: productName, categoryId: resolvedCategoryId });
      if (existing) {
        results.skipped.push({ row: rowNum, name: productName, sku: existing.sku, reason: 'Product already exists' });
        continue;
      }

      try {
        const basePrice = Number(row['Base Price']);
        const product = new Product({
          name: productName,
          description: row['Description'] ? String(row['Description']).trim() : undefined,
          categoryId: resolvedCategoryId,
          brand: row['Brand'] ? String(row['Brand']).trim() : undefined,
          pricing: {
            basePrice,
            mrp: row['MRP'] ? Number(row['MRP']) : undefined,
            gstRate: Number(row['GST Rate']),
            hsnCode: String(row['HSN Code']).trim()
          },
          inventory: {
            unit,
            minOrderQty: row['Min Order Qty'] ? parseInt(row['Min Order Qty']) : 1,
            packSize: row['Pack Size'] ? Number(row['Pack Size']) : 1,
            packLabel: row['Pack Label'] ? String(row['Pack Label']).trim() : '',
            packUom: row['Pack UOM'] ? String(row['Pack UOM']).trim() : ''
          },
          isActive: row['Is Active'] !== undefined && row['Is Active'] !== '' ? String(row['Is Active']).toLowerCase() !== 'false' && row['Is Active'] !== '0' : true
        });
        await product.save();
        await assignToAllCustomers(product._id, basePrice);

        results.success.push({ row: rowNum, sku: product.sku, name: product.name });
      } catch (err) {
        results.errors.push({ row: rowNum, error: err.message, data: row });
      }
    }

    res.json({
      message: `Bulk upload completed. ${results.success.length} created, ${results.skipped.length} skipped (duplicates), ${results.errors.length} failed.`,
      totalRows: rows.length,
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const downloadTemplate = (req, res) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=product_upload_template.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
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
  bulkUpload,
  excelBulkUpload,
  downloadTemplate,
  assignToAllCustomers
};