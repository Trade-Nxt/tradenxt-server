const Product = require('../models/Product');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const ClientRateCard = require('../models/ClientRateCard');
const CategoryMargin = require('../models/CategoryMargin');
const ItemMarginOverride = require('../models/ItemMarginOverride');
const ClientMarginProfile = require('../models/ClientMarginProfile');

const resolveImageUrl = (url) => {
  if (!url) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const serverBase = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
  return `${serverBase}${url.startsWith('/') ? '' : '/'}${url}`;
};

const resolveImages = (images) => {
  if (!images) return [];
  return images.map(img => ({ ...img, url: resolveImageUrl(img.url) }));
};

// Apply margin engine to a product — returns effective selling price
function applyMarginEngine(product, catMargin, itemOverride, clientProfile, clientProfileLevel1Set) {
  const basePrice = product.pricing?.basePrice || 0;
  const mrp = product.pricing?.mrp || 0;
  const level1 = product.categoryId?.level1MainCategory || '';

  let marginPct = catMargin ? catMargin.marginDefault : 0;
  if (itemOverride) marginPct = itemOverride.overrideMargin;
  const skipMrpCap = itemOverride?.skipMrpCap || false;

  if (clientProfile) {
    const appliesToCategory = !clientProfileLevel1Set || clientProfileLevel1Set.has(level1.toLowerCase());
    if (appliesToCategory) {
      marginPct = marginPct + clientProfile.marginAdjustment;
      if (marginPct < 0) marginPct = 0;
    }
  }

  let price = basePrice * (1 + marginPct / 100);
  price = Math.round(price * 100) / 100;
  if (mrp > 0 && !skipMrpCap && price > mrp * 0.95) {
    price = Math.round(mrp * 0.95 * 100) / 100;
  }
  return Math.ceil(price);
}

const getCustomerCatalog = async (req, res) => {
  try {
    const userRole = req.user.role;

    // Branch users must see only their branch's catalog; admins always use customerId
    const rawCustomerId = req.user.customerId?._id || req.user.customerId;
    const rawBranchId = req.user.branchId?._id || req.user.branchId;
    const isBranchRole = userRole === 'branch_admin' || userRole === 'branch_user';
    const customerId = (isBranchRole && rawBranchId) ? rawBranchId : rawCustomerId;

    // Admin view — no customer context, apply margin engine only
    if (!customerId && (userRole === 'super_admin' || userRole === 'ops_admin')) {
      const { category, search, page = 1, limit = 50 } = req.query;
      const pageNum = parseInt(page);
      const limitNum = parseInt(limit);

      let query = { isActive: true };
      if (category) query.categoryId = category;
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { sku: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } }
        ];
      }

      const total = await Product.countDocuments(query);
      const products = await Product.find(query)
        .populate('categoryId')
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean();

      const allMargins = await CategoryMargin.find({ isActive: true }).lean();
      const marginByName = {};
      allMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });

      const productIds = products.map(p => p._id);
      const allItemOverrides = await ItemMarginOverride.find({ productId: { $in: productIds }, isActive: true }).lean();
      const itemOverrideMap = {};
      allItemOverrides.forEach(o => { itemOverrideMap[o.productId.toString()] = o; });

      const formattedProducts = products.map(product => {
        const basePrice = product.pricing?.basePrice || 0;
        const mrp = product.pricing?.mrp || 0;
        const level1 = product.categoryId?.level1MainCategory || '';
        const catMargin = marginByName[level1.toLowerCase()];
        const itemOverride = itemOverrideMap[product._id.toString()];

        let sellingPrice = basePrice;
        if (catMargin || itemOverride) {
          let marginPct = catMargin ? catMargin.marginDefault : 0;
          if (itemOverride) marginPct = itemOverride.overrideMargin;
          const skipMrpCap = itemOverride?.skipMrpCap || false;
          sellingPrice = basePrice * (1 + marginPct / 100);
          sellingPrice = Math.round(sellingPrice * 100) / 100;
          if (mrp > 0 && !skipMrpCap && sellingPrice > mrp * 0.95) {
            sellingPrice = Math.round(mrp * 0.95 * 100) / 100;
          }
          sellingPrice = Math.ceil(sellingPrice);
        }

        return {
          _id: product._id, name: product.name, sku: product.sku,
          description: product.description, brand: product.brand,
          category: product.categoryId, images: resolveImages(product.images),
          customPrice: sellingPrice, basePrice, mrp,
          gstRate: product.pricing?.gstRate || 0, hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '', minOrderQty: product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false, isActive: product.isActive, tags: product.tags || []
        };
      });

      return res.json({
        products: formattedProducts,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) }
      });
    }

    if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

    const { category, search, page = 1, limit = 50 } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Get assigned product IDs for this customer
    const catalogEntries = await CustomerProductCatalog.find({ customerId, isActive: true })
      .select('productId')
      .lean();
    const assignedProductIds = catalogEntries.map(e => e.productId);

    // Build product query with DB-level search and category filter
    const mongoose = require('mongoose');
    const productQuery = { _id: { $in: assignedProductIds }, isActive: true };
    if (category && mongoose.Types.ObjectId.isValid(category)) productQuery.categoryId = category;
    if (search) {
      const s = { $regex: search, $options: 'i' };
      productQuery.$or = [{ name: s }, { sku: s }, { description: s }];
    }

    const now = new Date();

    const [total, products] = await Promise.all([
      Product.countDocuments(productQuery),
      Product.find(productQuery)
        .populate('categoryId')
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean()
    ]);

    // Client rate cards
    const activeClientRateCards = await ClientRateCard.find({
      customerId, isActive: true,
      validFrom: { $lte: now }, validTo: { $gte: now }
    }).lean();
    const clientRateCardMap = new Map();
    for (const rc of activeClientRateCards) clientRateCardMap.set(rc.productId.toString(), rc);

    // Margin data
    const allMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginByName = {};
    allMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });

    const allItemOverrides = await ItemMarginOverride.find({ productId: { $in: products.map(p => p._id) }, isActive: true }).lean();
    const itemOverrideMap = {};
    allItemOverrides.forEach(o => { itemOverrideMap[o.productId.toString()] = o; });

    const clientProfile = await ClientMarginProfile.findOne({ customerId, isActive: true }).lean();
    let clientProfileLevel1Set = null;
    if (clientProfile?.categories?.length > 0) {
      const Category = require('../models/Category');
      const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
      clientProfileLevel1Set = new Set(profileCats.map(c => c.level1MainCategory.toLowerCase()));
    }

    const formattedProducts = products.map(product => {
      const clientRC = clientRateCardMap.get(product._id.toString());
      const basePrice = product.pricing?.basePrice || 0;
      const mrp = product.pricing?.mrp || 0;
      const catMargin = marginByName[(product.categoryId?.level1MainCategory || '').toLowerCase()];
      const itemOverride = itemOverrideMap[product._id.toString()];
      const effectivePrice = clientRC
        ? clientRC.basePrice
        : applyMarginEngine(product, catMargin, itemOverride, clientProfile, clientProfileLevel1Set);
      const effectiveGstRate = clientRC ? clientRC.gstRate : (product.pricing?.gstRate || 0);
      return {
        _id: product._id, name: product.name, sku: product.sku,
        description: product.description, brand: product.brand,
        category: product.categoryId, images: resolveImages(product.images),
        customPrice: effectivePrice, basePrice, mrp,
        gstRate: effectiveGstRate, hsnCode: product.pricing?.hsnCode || '',
        unit: product.inventory?.unit || '', minOrderQty: product.inventory?.minOrderQty || 1,
        inStock: product.inventory?.inStock !== false, isActive: product.isActive, tags: product.tags || []
      };
    });

    res.json({
      products: formattedProducts,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCustomerProduct = async (req, res) => {
  try {
    const productId = req.params.id;
    const userRole = req.user.role;

    const rawCustomerId = req.user.customerId?._id || req.user.customerId;
    const rawBranchId = req.user.branchId?._id || req.user.branchId;
    const isBranchRole = userRole === 'branch_admin' || userRole === 'branch_user';
    const customerId = (isBranchRole && rawBranchId) ? rawBranchId : rawCustomerId;

    const product = await Product.findById(productId).populate('categoryId').lean();
    if (!product || !product.isActive) return res.status(404).json({ error: 'Product not found' });

    const basePrice = product.pricing?.basePrice || 0;
    const mrp = product.pricing?.mrp || 0;

    // Admin view
    if (!customerId && (userRole === 'super_admin' || userRole === 'ops_admin')) {
      const allMargins = await CategoryMargin.find({ isActive: true }).lean();
      const marginByName = {};
      allMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });
      const itemOverride = await ItemMarginOverride.findOne({ productId: product._id, isActive: true }).lean();
      const level1 = product.categoryId?.level1MainCategory || '';
      const catMargin = marginByName[level1.toLowerCase()];

      let sellingPrice = basePrice;
      if (catMargin || itemOverride) {
        let marginPct = catMargin ? catMargin.marginDefault : 0;
        if (itemOverride) marginPct = itemOverride.overrideMargin;
        const skipMrpCap = itemOverride?.skipMrpCap || false;
        sellingPrice = basePrice * (1 + marginPct / 100);
        sellingPrice = Math.round(sellingPrice * 100) / 100;
        if (mrp > 0 && !skipMrpCap && sellingPrice > mrp * 0.95) {
          sellingPrice = Math.round(mrp * 0.95 * 100) / 100;
        }
        sellingPrice = Math.ceil(sellingPrice);
      }

      return res.json({
        product: {
          _id: product._id, name: product.name, sku: product.sku,
          description: product.description, brand: product.brand,
          category: product.categoryId, images: resolveImages(product.images),
          customPrice: sellingPrice, basePrice, mrp,
          gstRate: product.pricing?.gstRate || 0, hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '', minOrderQty: product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false,
          specifications: product.specifications || [], tags: product.tags || []
        }
      });
    }

    if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

    // Verify this product is in the customer/branch's catalog
    const catalogEntry = await CustomerProductCatalog.findOne({ customerId, productId: product._id, isActive: true }).lean();
    if (!catalogEntry) return res.status(404).json({ error: 'Product not found' });

    const now = new Date();

    // Client rate card — the ONLY price override for clients
    // Vendor rate cards are for vendor settlement only, never shown to clients
    const clientRC = await ClientRateCard.findOne({
      customerId, productId: product._id, isActive: true,
      validFrom: { $lte: now }, validTo: { $gte: now }
    }).lean();

    if (clientRC) {
      return res.json({
        product: {
          _id: product._id, name: product.name, sku: product.sku,
          description: product.description, brand: product.brand,
          category: product.categoryId, images: resolveImages(product.images),
          customPrice: clientRC.basePrice, basePrice, mrp,
          gstRate: clientRC.gstRate || product.pricing?.gstRate || 0,
          hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '', minOrderQty: product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false,
          specifications: product.specifications || [], tags: product.tags || []
        }
      });
    }

    // No client rate card — apply margin engine
    const level1 = product.categoryId?.level1MainCategory || '';
    const allMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginByName = {};
    allMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });
    const catMargin = marginByName[level1.toLowerCase()];
    const itemOverride = await ItemMarginOverride.findOne({ productId: product._id, isActive: true }).lean();

    let marginPct = catMargin ? catMargin.marginDefault : 0;
    if (itemOverride) marginPct = itemOverride.overrideMargin;
    const skipMrpCap = itemOverride?.skipMrpCap || false;

    const clientProfile = await ClientMarginProfile.findOne({ customerId, isActive: true }).lean();
    if (clientProfile) {
      let clientProfileLevel1Set = null;
      if (clientProfile.categories?.length > 0) {
        const Category = require('../models/Category');
        const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
        clientProfileLevel1Set = new Set(profileCats.map(c => c.level1MainCategory.toLowerCase()));
      }
      const appliesToCategory = !clientProfileLevel1Set || clientProfileLevel1Set.has(level1.toLowerCase());
      if (appliesToCategory) {
        marginPct = marginPct + clientProfile.marginAdjustment;
        if (marginPct < 0) marginPct = 0;
      }
    }

    let effectivePrice = basePrice * (1 + marginPct / 100);
    effectivePrice = Math.round(effectivePrice * 100) / 100;
    if (mrp > 0 && !skipMrpCap && effectivePrice > mrp * 0.95) {
      effectivePrice = Math.round(mrp * 0.95 * 100) / 100;
    }
    effectivePrice = Math.ceil(effectivePrice);

    res.json({
      product: {
        _id: product._id, name: product.name, sku: product.sku,
        description: product.description, brand: product.brand,
        category: product.categoryId, images: resolveImages(product.images),
        customPrice: effectivePrice, basePrice, mrp,
        gstRate: product.pricing?.gstRate || 0, hsnCode: product.pricing?.hsnCode || '',
        unit: product.inventory?.unit || '', minOrderQty: product.inventory?.minOrderQty || 1,
        inStock: product.inventory?.inStock !== false,
        specifications: product.specifications || [], tags: product.tags || []
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getCustomerCategories = async (req, res) => {
  try {
    const customerId = req.user.customerId;
    if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

    const customerCatalog = await CustomerProductCatalog.find({ customerId, isActive: true })
      .populate({ path: 'productId', populate: { path: 'category' } })
      .lean();

    const categoriesMap = new Map();
    customerCatalog.forEach(item => {
      if (item.productId?.category) {
        const cat = item.productId.category;
        if (!categoriesMap.has(cat._id.toString())) {
          categoriesMap.set(cat._id.toString(), { _id: cat._id, name: cat.name, description: cat.description, productCount: 1 });
        } else {
          categoriesMap.get(cat._id.toString()).productCount++;
        }
      }
    });

    res.json({ categories: Array.from(categoriesMap.values()) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Admin-facing: get assigned products for a specific customer — DB-level search + pagination
const getAdminCustomerCatalog = async (req, res) => {
  try {
    const { customerId, search, page = 1, limit = 50 } = req.query;
    if (!customerId) return res.status(400).json({ error: 'customerId is required' });

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Get assigned product IDs for this customer
    const catalogEntries = await CustomerProductCatalog.find({ customerId, isActive: true })
      .select('productId')
      .lean();
    const assignedProductIds = catalogEntries.map(e => e.productId);

    const productQuery = { _id: { $in: assignedProductIds }, isActive: true };
    if (search) {
      const s = { $regex: search, $options: 'i' };
      productQuery.$or = [{ name: s }, { sku: s }, { brand: s }];
    }

    const [total, products] = await Promise.all([
      Product.countDocuments(productQuery),
      Product.find(productQuery)
        .populate('categoryId')
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean()
    ]);

    res.json({
      products: products.map(p => ({
        _id: p._id,
        name: p.name,
        sku: p.sku,
        brand: p.brand,
        category: p.categoryId,
        basePrice: p.pricing?.basePrice || 0,
        mrp: p.pricing?.mrp || 0,
        gstRate: p.pricing?.gstRate || 0,
        hsnCode: p.pricing?.hsnCode || '',
        unit: p.inventory?.unit || '',
        inStock: p.inventory?.inStock !== false,
        isActive: p.isActive
      })),
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getCustomerCatalog, getCustomerProduct, getCustomerCategories, getAdminCustomerCatalog };
