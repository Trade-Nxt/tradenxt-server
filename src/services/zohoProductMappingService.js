/**
 * zohoProductMappingService.js
 * Manages TradeNXT Product ↔ Zoho Books Item mappings.
 * Rules:
 *   - One TradeNXT product → one active Zoho item per org (enforced by DB index)
 *   - One Zoho item → one active TradeNXT product per org (enforced by DB index)
 *   - Never auto-map by name/SKU similarity — user must confirm every mapping
 */
const ZohoProductMapping = require('../models/ZohoProductMapping');
const ZohoItem = require('../models/ZohoItem');
const Product = require('../models/Product');

function getOrgId() {
  const orgId = process.env.ZOHO_ORGANIZATION_ID;
  if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID not configured');
  return orgId;
}

function appErr(msg, status) {
  return Object.assign(new Error(msg), { statusCode: status });
}

// ─── List / search ────────────────────────────────────────────────────────────

async function getProductMappings({ page = 1, limit = 20, search = '', filter = 'all' } = {}) {
  const organizationId = getOrgId();

  if (filter === 'unmapped') {
    // Products with no active mapping
    const mappedIds = await ZohoProductMapping.distinct('tradeNxtProductId', { organizationId, status: 'active' });
    const productFilter = { _id: { $nin: mappedIds }, isActive: true };
    if (search) {
      productFilter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
      ];
    }
    const [products, total] = await Promise.all([
      Product.find(productFilter).select('name sku pricing.hsnCode pricing.gstRate').skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(productFilter),
    ]);
    return {
      mappings: products.map(p => ({ tradeNxtProduct: p, zohoItem: null, mapping: null })),
      total,
      pages: Math.ceil(total / limit),
    };
  }

  if (filter === 'mapped') {
    const mappingFilter = { organizationId, status: 'active' };
    const [mappings, total] = await Promise.all([
      ZohoProductMapping.find(mappingFilter)
        .populate('tradeNxtProductId', 'name sku pricing.hsnCode pricing.gstRate')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ZohoProductMapping.countDocuments(mappingFilter),
    ]);

    // Attach ZohoItem details
    const zohoItemIds = mappings.map(m => m.zohoItemId);
    const zohoItems = await ZohoItem.find({ organizationId, zohoItemId: { $in: zohoItemIds } })
      .select('zohoItemId itemName sku hsnOrSac taxName taxPercentage taxId status')
      .lean();
    const itemMap = {};
    zohoItems.forEach(i => { itemMap[i.zohoItemId] = i; });

    return {
      mappings: mappings.map(m => ({
        mapping: m,
        tradeNxtProduct: m.tradeNxtProductId,
        zohoItem: itemMap[m.zohoItemId] || null,
      })),
      total,
      pages: Math.ceil(total / limit),
    };
  }

  // All products (mapped + unmapped combined)
  const productFilter = { isActive: true };
  if (search) {
    productFilter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { sku: { $regex: search, $options: 'i' } },
    ];
  }
  const [products, total] = await Promise.all([
    Product.find(productFilter).select('name sku pricing.hsnCode pricing.gstRate').sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(productFilter),
  ]);

  const productIds = products.map(p => p._id);
  const existingMappings = await ZohoProductMapping.find({
    tradeNxtProductId: { $in: productIds },
    organizationId,
    status: 'active',
  }).lean();
  const mappingByProduct = {};
  existingMappings.forEach(m => { mappingByProduct[m.tradeNxtProductId.toString()] = m; });

  const zohoItemIds = existingMappings.map(m => m.zohoItemId);
  const zohoItems = await ZohoItem.find({ organizationId, zohoItemId: { $in: zohoItemIds } })
    .select('zohoItemId itemName sku hsnOrSac taxName taxPercentage taxId status')
    .lean();
  const itemMap = {};
  zohoItems.forEach(i => { itemMap[i.zohoItemId] = i; });

  return {
    mappings: products.map(p => {
      const mapping = mappingByProduct[p._id.toString()] || null;
      return {
        tradeNxtProduct: p,
        mapping,
        zohoItem: mapping ? (itemMap[mapping.zohoItemId] || null) : null,
      };
    }),
    total,
    pages: Math.ceil(total / limit),
  };
}

async function getMappingStats() {
  const organizationId = getOrgId();
  const [totalProducts, totalZohoItems, mappedCount] = await Promise.all([
    Product.countDocuments({ isActive: true }),
    ZohoItem.countDocuments({ organizationId, status: 'active' }),
    ZohoProductMapping.countDocuments({ organizationId, status: 'active' }),
  ]);
  return {
    totalProducts,
    totalZohoItems,
    mappedProducts: mappedCount,
    unmappedProducts: Math.max(0, totalProducts - mappedCount),
  };
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

async function createProductMapping({ tradeNxtProductId, zohoItemId, notes = '', userId }) {
  const organizationId = getOrgId();

  // Validate TradeNXT product exists
  const product = await Product.findById(tradeNxtProductId).lean();
  if (!product) throw appErr('TradeNXT product not found.', 404);

  // Validate Zoho item exists in this org and is active
  const zohoItem = await ZohoItem.findOne({ organizationId, zohoItemId, status: 'active' }).lean();
  if (!zohoItem) throw appErr('Zoho item not found in imported master data or is inactive.', 404);

  // Check if this Zoho item is already mapped to another product in this org
  const existingZohoMapping = await ZohoProductMapping.findOne({ zohoItemId, organizationId, status: 'active' });
  if (existingZohoMapping && existingZohoMapping.tradeNxtProductId.toString() !== tradeNxtProductId.toString()) {
    throw appErr(`This Zoho item is already mapped to another TradeNXT product. Remove that mapping first.`, 409);
  }

  // Deactivate any existing active mapping for this product+org
  await ZohoProductMapping.updateMany(
    { tradeNxtProductId, organizationId, status: 'active' },
    { status: 'inactive', updatedBy: userId }
  );

  return ZohoProductMapping.create({
    tradeNxtProductId,
    zohoItemId,
    zohoItemName: zohoItem.itemName,
    zohoItemSku: zohoItem.sku,
    organizationId,
    status: 'active',
    notes,
    createdBy: userId,
    updatedBy: userId,
  });
}

async function updateProductMapping(mappingId, { zohoItemId, notes, userId }) {
  const organizationId = getOrgId();
  const mapping = await ZohoProductMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw appErr('Mapping not found.', 404);

  if (zohoItemId && zohoItemId !== mapping.zohoItemId) {
    const zohoItem = await ZohoItem.findOne({ organizationId, zohoItemId, status: 'active' }).lean();
    if (!zohoItem) throw appErr('Zoho item not found or inactive.', 404);

    // Check if target Zoho item is already mapped to a different product
    const conflict = await ZohoProductMapping.findOne({
      zohoItemId,
      organizationId,
      status: 'active',
      _id: { $ne: mappingId },
    });
    if (conflict) throw appErr('This Zoho item is already mapped to another TradeNXT product.', 409);

    mapping.zohoItemId = zohoItemId;
    mapping.zohoItemName = zohoItem.itemName;
    mapping.zohoItemSku = zohoItem.sku;
  }
  if (notes !== undefined) mapping.notes = notes;
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

async function removeProductMapping(mappingId, userId) {
  const organizationId = getOrgId();
  const mapping = await ZohoProductMapping.findOne({ _id: mappingId, organizationId });
  if (!mapping) throw appErr('Mapping not found.', 404);
  mapping.status = 'inactive';
  mapping.updatedBy = userId;
  await mapping.save();
  return mapping;
}

// ─── Invoice sync helper ──────────────────────────────────────────────────────

/**
 * Resolves all invoice line items to Zoho item IDs using explicit product mappings.
 * Returns { resolved, unresolved } — never falls back to SKU matching.
 * If ANY item is unresolved, the caller must block the sync.
 */
async function resolveInvoiceLineItems(items, organizationId) {
  const resolved = [];
  const unresolved = [];

  for (const item of items) {
    const productId = item.productId;
    let zohoItem = null;
    let mapping = null;

    if (productId) {
      mapping = await ZohoProductMapping.findOne({
        tradeNxtProductId: productId,
        organizationId,
        status: 'active',
      }).lean();

      if (mapping) {
        zohoItem = await ZohoItem.findOne({
          organizationId,
          zohoItemId: mapping.zohoItemId,
          status: 'active',
        }).lean();
      }
    }

    if (!zohoItem) {
      unresolved.push({
        name: item.name || 'Unknown',
        sku: item.sku || '',
        productId: productId?.toString() || null,
      });
      continue;
    }

    // Build Zoho line item — use mapped item's tax_id if available
    const lineItem = {
      item_id: zohoItem.zohoItemId,
      name: item.name || zohoItem.itemName,
      description: item.sku || zohoItem.sku || '',
      quantity: item.quantity || 1,
      rate: item.unitPrice || 0,
      hsn_or_sac: item.hsnCode || zohoItem.hsnOrSac || '',
      ...(item.discountAmount ? { discount: item.discountAmount } : {}),
    };

    // Tax: prefer Zoho item's tax_id (correct for the org); fall back to percentage only if no tax_id
    if (zohoItem.taxId) {
      lineItem.tax_id = zohoItem.taxId;
    } else if (item.gstRate != null) {
      lineItem.tax_percentage = item.gstRate;
    }

    resolved.push(lineItem);
  }

  return { resolved, unresolved };
}

// ─── Suggestions ──────────────────────────────────────────────────────────────

async function suggestZohoItemsForProduct(tradeNxtProductId) {
  const organizationId = getOrgId();
  const product = await Product.findById(tradeNxtProductId).lean();
  if (!product) return [];

  const orConditions = [];
  if (product.sku) orConditions.push({ sku: product.sku });
  if (product.name) orConditions.push({ itemName: new RegExp(product.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });

  if (!orConditions.length) return [];

  return ZohoItem.find({ organizationId, status: 'active', $or: orConditions })
    .select('zohoItemId itemName sku hsnOrSac taxName taxPercentage unit status')
    .limit(5)
    .lean();
}

module.exports = {
  getProductMappings,
  getMappingStats,
  createProductMapping,
  updateProductMapping,
  removeProductMapping,
  resolveInvoiceLineItems,
  suggestZohoItemsForProduct,
};
