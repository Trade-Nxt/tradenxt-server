/**
 * zohoProductMapping.test.js
 * Tests for ZohoProductMapping model and service.
 * Uses MongoDB in-memory server — no real Zoho credentials required.
 */
const mongoose = require('mongoose');
const ZohoProductMapping = require('../src/models/ZohoProductMapping');
const ZohoItem = require('../src/models/ZohoItem');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');
const {
  createProductMapping,
  updateProductMapping,
  removeProductMapping,
  getProductMappings,
  getMappingStats,
  resolveInvoiceLineItems,
  suggestZohoItemsForProduct,
} = require('../src/services/zohoProductMappingService');

const ORG_ID = 'test-org-123';

beforeEach(() => {
  process.env.ZOHO_ORGANIZATION_ID = ORG_ID;
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

let _catCounter = 0;
async function makeCategory() {
  _catCounter++;
  const num = String(_catCounter).padStart(8, '0');
  return Category.create({
    categoryId: `TC-${num}`,
    level1MainCategory: 'Test',
    level2SubCategory: 'Sub',
    level3ProductType: 'Type',
    hsnCode: num,
    isActive: true,
  });
}

async function makeProduct(overrides = {}) {
  const cat = await makeCategory();
  return Product.create({
    name: overrides.name || 'Test Product',
    sku: overrides.sku || `SKU-${Date.now()}`,
    categoryId: cat._id,
    pricing: { basePrice: 100, gstRate: 18, hsnCode: '1234' },
    inventory: { unit: 'piece' },
    isActive: true,
    ...overrides,
  });
}

async function makeZohoItem(overrides = {}) {
  return ZohoItem.create({
    organizationId: ORG_ID,
    zohoItemId: overrides.zohoItemId || `ZITEM-${Date.now()}-${Math.random()}`,
    itemName: overrides.itemName || 'Zoho Item',
    sku: overrides.sku || `ZSKU-${Date.now()}`,
    itemType: 'sales_and_purchases',
    taxId: 'TAX-GST18',
    taxName: 'GST 18%',
    taxPercentage: 18,
    status: overrides.status || 'active',
    isActive: overrides.status !== 'inactive',
    ...overrides,
  });
}

// ─── createProductMapping ─────────────────────────────────────────────────────

describe('createProductMapping', () => {
  test('creates a valid mapping', async () => {
    const product = await makeProduct();
    const zohoItem = await makeZohoItem();

    const mapping = await createProductMapping({
      tradeNxtProductId: product._id,
      zohoItemId: zohoItem.zohoItemId,
      notes: 'test',
      userId: 'user1',
    });

    expect(mapping.status).toBe('active');
    expect(mapping.zohoItemId).toBe(zohoItem.zohoItemId);
    expect(mapping.zohoItemName).toBe(zohoItem.itemName);
    expect(mapping.organizationId).toBe(ORG_ID);
  });

  test('rejects invalid TradeNXT product ID', async () => {
    const zohoItem = await makeZohoItem();
    await expect(
      createProductMapping({ tradeNxtProductId: new mongoose.Types.ObjectId(), zohoItemId: zohoItem.zohoItemId, userId: 'u1' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test('rejects invalid Zoho item ID', async () => {
    const product = await makeProduct();
    await expect(
      createProductMapping({ tradeNxtProductId: product._id, zohoItemId: 'nonexistent', userId: 'u1' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test('rejects inactive Zoho item', async () => {
    const product = await makeProduct();
    const zohoItem = await makeZohoItem({ status: 'inactive' });
    await expect(
      createProductMapping({ tradeNxtProductId: product._id, zohoItemId: zohoItem.zohoItemId, userId: 'u1' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test('prevents duplicate: same Zoho item mapped to two products', async () => {
    const product1 = await makeProduct({ name: 'P1', sku: 'S1' });
    const product2 = await makeProduct({ name: 'P2', sku: 'S2' });
    const zohoItem = await makeZohoItem({ zohoItemId: 'SHARED-ITEM' });

    await createProductMapping({ tradeNxtProductId: product1._id, zohoItemId: zohoItem.zohoItemId, userId: 'u1' });

    await expect(
      createProductMapping({ tradeNxtProductId: product2._id, zohoItemId: zohoItem.zohoItemId, userId: 'u1' })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  test('replacing existing mapping deactivates old one', async () => {
    const product = await makeProduct();
    const item1 = await makeZohoItem({ zohoItemId: 'ITEM-A' });
    const item2 = await makeZohoItem({ zohoItemId: 'ITEM-B' });

    await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: item1.zohoItemId, userId: 'u1' });
    await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: item2.zohoItemId, userId: 'u1' });

    const active = await ZohoProductMapping.find({ tradeNxtProductId: product._id, organizationId: ORG_ID, status: 'active' });
    expect(active).toHaveLength(1);
    expect(active[0].zohoItemId).toBe(item2.zohoItemId);
  });

  test('cross-organization isolation: same product can map to different orgs', async () => {
    const product = await makeProduct();
    const item1 = await makeZohoItem({ zohoItemId: 'ORG1-ITEM', organizationId: 'org-1' });
    const item2 = await makeZohoItem({ zohoItemId: 'ORG2-ITEM', organizationId: 'org-2' });

    process.env.ZOHO_ORGANIZATION_ID = 'org-1';
    await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: item1.zohoItemId, userId: 'u1' });

    process.env.ZOHO_ORGANIZATION_ID = 'org-2';
    const m2 = await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: item2.zohoItemId, userId: 'u1' });
    expect(m2.organizationId).toBe('org-2');

    process.env.ZOHO_ORGANIZATION_ID = ORG_ID;
  });
});

// ─── updateProductMapping ─────────────────────────────────────────────────────

describe('updateProductMapping', () => {
  test('updates zohoItemId and notes', async () => {
    const product = await makeProduct();
    const item1 = await makeZohoItem({ zohoItemId: 'ITEM-UPD-1' });
    const item2 = await makeZohoItem({ zohoItemId: 'ITEM-UPD-2' });

    const mapping = await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: item1.zohoItemId, userId: 'u1' });
    const updated = await updateProductMapping(mapping._id, { zohoItemId: item2.zohoItemId, notes: 'updated', userId: 'u1' });

    expect(updated.zohoItemId).toBe(item2.zohoItemId);
    expect(updated.notes).toBe('updated');
  });

  test('rejects update to already-mapped Zoho item', async () => {
    const p1 = await makeProduct({ name: 'P1', sku: 'UP1' });
    const p2 = await makeProduct({ name: 'P2', sku: 'UP2' });
    const item1 = await makeZohoItem({ zohoItemId: 'ITEM-CONFLICT-1' });
    const item2 = await makeZohoItem({ zohoItemId: 'ITEM-CONFLICT-2' });

    const m1 = await createProductMapping({ tradeNxtProductId: p1._id, zohoItemId: item1.zohoItemId, userId: 'u1' });
    await createProductMapping({ tradeNxtProductId: p2._id, zohoItemId: item2.zohoItemId, userId: 'u1' });

    await expect(
      updateProductMapping(m1._id, { zohoItemId: item2.zohoItemId, userId: 'u1' })
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

// ─── removeProductMapping ─────────────────────────────────────────────────────

describe('removeProductMapping', () => {
  test('deactivates mapping without deleting records', async () => {
    const product = await makeProduct();
    const zohoItem = await makeZohoItem({ zohoItemId: 'ITEM-REM' });
    const mapping = await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: zohoItem.zohoItemId, userId: 'u1' });

    await removeProductMapping(mapping._id, 'u1');

    const found = await ZohoProductMapping.findById(mapping._id);
    expect(found.status).toBe('inactive');

    // Product and ZohoItem still exist
    const p = await Product.findById(product._id);
    const z = await ZohoItem.findOne({ zohoItemId: zohoItem.zohoItemId });
    expect(p).toBeTruthy();
    expect(z).toBeTruthy();
  });
});

// ─── getMappingStats ──────────────────────────────────────────────────────────

describe('getMappingStats', () => {
  test('returns correct counts', async () => {
    const p1 = await makeProduct({ name: 'Stat1', sku: 'ST1' });
    const p2 = await makeProduct({ name: 'Stat2', sku: 'ST2' });
    const item = await makeZohoItem({ zohoItemId: 'STAT-ITEM' });

    await createProductMapping({ tradeNxtProductId: p1._id, zohoItemId: item.zohoItemId, userId: 'u1' });

    const stats = await getMappingStats();
    expect(stats.mappedProducts).toBe(1);
    expect(stats.totalProducts).toBeGreaterThanOrEqual(2);
    expect(stats.unmappedProducts).toBeGreaterThanOrEqual(1);
  });
});

// ─── resolveInvoiceLineItems ──────────────────────────────────────────────────

describe('resolveInvoiceLineItems', () => {
  test('resolves mapped items correctly', async () => {
    const product = await makeProduct({ name: 'Mapped Product', sku: 'MP1' });
    const zohoItem = await makeZohoItem({ zohoItemId: 'RESOLVE-ITEM', taxId: 'TAX-18' });
    await createProductMapping({ tradeNxtProductId: product._id, zohoItemId: zohoItem.zohoItemId, userId: 'u1' });

    const items = [{ productId: product._id, name: 'Mapped Product', sku: 'MP1', quantity: 2, unitPrice: 500, gstRate: 18 }];
    const { resolved, unresolved } = await resolveInvoiceLineItems(items, ORG_ID);

    expect(unresolved).toHaveLength(0);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].item_id).toBe(zohoItem.zohoItemId);
    expect(resolved[0].quantity).toBe(2);
    expect(resolved[0].rate).toBe(500);
    expect(resolved[0].tax_id).toBe('TAX-18');
  });

  test('reports unresolved items when no mapping exists', async () => {
    const product = await makeProduct({ name: 'Unmapped', sku: 'UM1' });
    const items = [{ productId: product._id, name: 'Unmapped', sku: 'UM1', quantity: 1, unitPrice: 100 }];

    const { resolved, unresolved } = await resolveInvoiceLineItems(items, ORG_ID);

    expect(resolved).toHaveLength(0);
    expect(unresolved).toHaveLength(1);
    expect(unresolved[0].name).toBe('Unmapped');
  });

  test('does NOT fall back to SKU matching', async () => {
    // Zoho item has same SKU as product but no explicit mapping
    const product = await makeProduct({ name: 'SKU Match', sku: 'SAME-SKU' });
    await makeZohoItem({ zohoItemId: 'SKU-MATCH-ITEM', sku: 'SAME-SKU' });

    const items = [{ productId: product._id, name: 'SKU Match', sku: 'SAME-SKU', quantity: 1, unitPrice: 100 }];
    const { resolved, unresolved } = await resolveInvoiceLineItems(items, ORG_ID);

    // Must NOT auto-resolve via SKU — explicit mapping required
    expect(resolved).toHaveLength(0);
    expect(unresolved).toHaveLength(1);
  });

  test('reports unresolved when product has no productId', async () => {
    const items = [{ name: 'No ID Item', sku: 'NOID', quantity: 1, unitPrice: 50 }];
    const { resolved, unresolved } = await resolveInvoiceLineItems(items, ORG_ID);
    expect(unresolved).toHaveLength(1);
  });
});
