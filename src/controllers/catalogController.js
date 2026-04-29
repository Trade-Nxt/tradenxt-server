const Product = require('../models/Product');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const ClientRateCard = require('../models/ClientRateCard');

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
      
      const formattedProducts = products.map(product => ({
        _id: product._id,
        name: product.name,
        sku: product.sku,
        description: product.description,
        brand: product.brand,
        category: product.categoryId,
        images: resolveImages(product.images),
        customPrice: product.pricing?.basePrice || 0,
        basePrice: product.pricing?.basePrice || 0,
        mrp: product.pricing?.mrp || 0,
        gstRate: product.pricing?.gstRate || 0,
        hsnCode: product.pricing?.hsnCode || '',
        unit: product.inventory?.unit || '',
        minOrderQty: product.inventory?.minOrderQty || 1,
        stockStatus: product.inventory?.stockStatus || 'out_of_stock',
        inStock: product.inventory?.stockStatus === 'in_stock',
        isActive: product.isActive,
        tags: product.tags || []
      }));
      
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

    // Map products with custom pricing (rate card > catalog > base)
    let products = customerCatalog
      .filter(item => item.productId)
      .map(item => {
        const product = item.productId;
        const rc = rateCardMap.get(product._id.toString());

        let effectivePrice = item.customPrice;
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
          stockStatus: product.inventory?.stockStatus || 'out_of_stock',
          inStock: product.inventory?.stockStatus === 'in_stock',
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
          stockStatus: product.inventory?.stockStatus || 'out_of_stock',
          inStock: product.inventory?.stockStatus === 'in_stock',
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
