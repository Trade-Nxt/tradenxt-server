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

const getCustomerCatalog = async (req, res) => {
  try {
    const customerId = req.user.customerId;
    const userRole = req.user.role;
    
    // If admin user, show all products
    if (!customerId && (userRole === 'super_admin' || userRole === 'ops_admin')) {
      const { category, search, page = 1, limit = 50 } = req.query;
      
      let query = { isActive: true };
      if (category) {
        query.categoryId = category;
      }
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
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .lean();

      // Load all margin data for full price calculation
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
          // Layer 1: category margin, Layer 2: item override
          let marginPct = catMargin ? catMargin.marginDefault : 0;
          if (itemOverride) marginPct = itemOverride.overrideMargin;
          const skipMrpCap = itemOverride?.skipMrpCap || false;

          sellingPrice = basePrice * (1 + marginPct / 100);
          sellingPrice = Math.round(sellingPrice * 100) / 100;

          // Layer 4: MRP cap
          if (mrp > 0 && !skipMrpCap && sellingPrice > mrp * 0.95) {
            sellingPrice = Math.round(mrp * 0.95 * 100) / 100;
          }
          sellingPrice = Math.ceil(sellingPrice);
        }

        return {
          _id: product._id,
          name: product.name,
          sku: product.sku,
          description: product.description,
          brand: product.brand,
          category: product.categoryId,
          images: resolveImages(product.images),
          customPrice: sellingPrice,
          basePrice,
          mrp,
          gstRate: product.pricing?.gstRate || 0,
          hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '',
          minOrderQty: product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false,
          isActive: product.isActive,
          tags: product.tags || []
        };
      });
      
      return res.json({
        products: formattedProducts,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    }
    
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const { category, search, page = 1, limit = 50 } = req.query;
    
    // Get customer's product catalog
    const catalogQuery = { customerId, isActive: true };
    const customerCatalog = await CustomerProductCatalog.find(catalogQuery)
      .populate({
        path: 'productId',
        populate: { path: 'categoryId' }
      })
      .lean();

    // Get active client rate cards for this customer
    const branchId = req.user.branchId?._id || req.user.branchId || null;
    const now = new Date();
    const activeRateCards = await ClientRateCard.find({
      customerId,
      isActive: true,
      validFrom: { $lte: now },
      validTo: { $gte: now }
    }).lean();

    // Build a map of productId -> rate card for quick lookup
    const rateCardMap = new Map();
    for (const rc of activeRateCards) {
      rateCardMap.set(rc.productId.toString(), rc);
    }

    // Load all margin data for full price calculation
    const allMargins = await CategoryMargin.find({ isActive: true }).lean();
    const marginByName = {};
    allMargins.forEach(m => { if (m.categoryName) marginByName[m.categoryName.toLowerCase()] = m; });

    const catalogProductIds = customerCatalog.filter(i => i.productId).map(i => i.productId._id);
    const allItemOverrides = await ItemMarginOverride.find({ productId: { $in: catalogProductIds }, isActive: true }).lean();
    const itemOverrideMap = {};
    allItemOverrides.forEach(o => { itemOverrideMap[o.productId.toString()] = o; });

    // Load client margin profile for this customer
    const clientProfile = await ClientMarginProfile.findOne({ customerId, isActive: true }).lean();

    // Pre-resolve client profile category restrictions to level1 names
    let clientProfileLevel1Set = null; // null means applies to all
    if (clientProfile && clientProfile.categories.length > 0) {
      const Category = require('../models/Category');
      const profileCats = await Category.find({ _id: { $in: clientProfile.categories } }).select('level1MainCategory').lean();
      clientProfileLevel1Set = new Set(profileCats.map(c => c.level1MainCategory.toLowerCase()));
    }

    // Map products with custom pricing (rate card > full margin engine > base)
    // Only include products where the product itself is active (visible on site)
    let products = customerCatalog
      .filter(item => item.productId && item.productId.isActive === true)
      .map(item => {
        const product = item.productId;
        const rc = rateCardMap.get(product._id.toString());

        // Full margin calculation: Layer1 (category) → Layer2 (item) → Layer3 (client) → Layer4 (MRP cap)
        const basePrice = product.pricing?.basePrice || 0;
        const mrp = product.pricing?.mrp || 0;
        const level1 = product.categoryId?.level1MainCategory || '';
        const catMargin = marginByName[level1.toLowerCase()];
        const itemOverride = itemOverrideMap[product._id.toString()];

        let marginPct = catMargin ? catMargin.marginDefault : 0;
        if (itemOverride) marginPct = itemOverride.overrideMargin;
        const skipMrpCap = itemOverride?.skipMrpCap || false;

        // Layer 3: Client-level adjustment
        if (clientProfile) {
          const productLevel1 = level1.toLowerCase();
          const appliesToCategory = !clientProfileLevel1Set || clientProfileLevel1Set.has(productLevel1);
          if (appliesToCategory) {
            marginPct = marginPct + clientProfile.marginAdjustment;
            if (marginPct < 0) marginPct = 0;
          }
        }

        let marginAppliedPrice = basePrice * (1 + marginPct / 100);
        marginAppliedPrice = Math.round(marginAppliedPrice * 100) / 100;

        // Layer 4: MRP cap
        if (mrp > 0 && !skipMrpCap && marginAppliedPrice > mrp * 0.95) {
          marginAppliedPrice = Math.round(mrp * 0.95 * 100) / 100;
        }
        marginAppliedPrice = Math.ceil(marginAppliedPrice);

        let effectivePrice = marginAppliedPrice;
        let effectiveGstRate = product.pricing?.gstRate || 0;

        if (rc) {
          // Use rate card price (branch-aware)
          effectivePrice = rc.basePrice;
          if (branchId && rc.branchPricing?.length > 0) {
            const branchOverride = rc.branchPricing.find(
              bp => bp.branchId.toString() === branchId.toString()
            );
            if (branchOverride) effectivePrice = branchOverride.price;
          }
          effectiveGstRate = rc.gstRate;
          // Remove from map so we can add rate-card-only products later
          rateCardMap.delete(product._id.toString());
        }

        return {
          _id: product._id,
          name: product.name,
          sku: product.sku,
          description: product.description,
          brand: product.brand,
          category: product.categoryId,
          images: resolveImages(product.images),
          customPrice: effectivePrice,
          basePrice: product.pricing?.basePrice || 0,
          mrp: product.pricing?.mrp || 0,
          gstRate: effectiveGstRate,
          hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '',
          minOrderQty: rc?.moq || product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false,
          isActive: item.isActive,
          tags: product.tags || []
        };
      });

    // Add products that have rate cards but are NOT in CustomerProductCatalog
    if (rateCardMap.size > 0) {
      const extraProductIds = Array.from(rateCardMap.keys());
      const extraProducts = await Product.find({ _id: { $in: extraProductIds }, isActive: true })
        .populate('categoryId').lean();

      for (const product of extraProducts) {
        const rc = rateCardMap.get(product._id.toString());
        if (!rc) continue;

        let effectivePrice = rc.basePrice;
        if (branchId && rc.branchPricing?.length > 0) {
          const branchOverride = rc.branchPricing.find(
            bp => bp.branchId.toString() === branchId.toString()
          );
          if (branchOverride) effectivePrice = branchOverride.price;
        }

        products.push({
          _id: product._id,
          name: product.name,
          sku: product.sku,
          description: product.description,
          brand: product.brand,
          category: product.categoryId,
          images: resolveImages(product.images),
          customPrice: effectivePrice,
          basePrice: product.pricing?.basePrice || 0,
          mrp: product.pricing?.mrp || 0,
          gstRate: rc.gstRate,
          hsnCode: product.pricing?.hsnCode || '',
          unit: product.inventory?.unit || '',
          minOrderQty: rc.moq || product.inventory?.minOrderQty || 1,
          inStock: product.inventory?.inStock !== false,
          isActive: true,
          tags: product.tags || []
        });
      }
    }

    // Apply filters
    if (category) {
      products = products.filter(p => p.category?._id?.toString() === category);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      products = products.filter(p => 
        p.name?.toLowerCase().includes(searchLower) ||
        p.sku?.toLowerCase().includes(searchLower) ||
        p.description?.toLowerCase().includes(searchLower)
      );
    }

    // Pagination
    const total = products.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const paginatedProducts = products.slice(startIndex, endIndex);

    res.json({
      products: paginatedProducts,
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

const getCustomerCategories = async (req, res) => {
  try {
    const customerId = req.user.customerId;
    
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID not found' });
    }

    const customerCatalog = await CustomerProductCatalog.find({ 
      customerId, 
      isActive: true 
    })
      .populate({
        path: 'productId',
        populate: { path: 'category' }
      })
      .lean();

    // Extract unique categories
    const categoriesMap = new Map();
    customerCatalog.forEach(item => {
      if (item.productId?.category) {
        const cat = item.productId.category;
        if (!categoriesMap.has(cat._id.toString())) {
          categoriesMap.set(cat._id.toString(), {
            _id: cat._id,
            name: cat.name,
            description: cat.description,
            productCount: 1
          });
        } else {
          const existing = categoriesMap.get(cat._id.toString());
          existing.productCount++;
        }
      }
    });

    const categories = Array.from(categoriesMap.values());

    res.json({ categories });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getCustomerCatalog,
  getCustomerCategories
};
