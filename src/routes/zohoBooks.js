const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { USER_ROLES } = require('../config/constants');
const c = require('../controllers/zohoBooksController');

const adminOnly = [authenticate, authorize([USER_ROLES.SUPER_ADMIN])];

// ─── Connection / OAuth ───────────────────────────────────────────────────────
router.get('/connection', ...adminOnly, c.getConnection);
router.post('/connection/test', ...adminOnly, c.testConnection);
// Returns the authorization URL with CSRF state — requires auth so only admins can initiate
router.get('/auth/url', ...adminOnly, c.getAuthUrl);
// OAuth callback — no auth middleware (Zoho redirects here with code)
// CSRF state is validated inside the handler
router.get('/auth/callback', c.oauthCallback);

// ─── Client Master ────────────────────────────────────────────────────────────
router.get('/clients/stats', ...adminOnly, c.getZohoClientStats);
router.get('/clients', ...adminOnly, c.getZohoClients);
router.post('/clients/sync', ...adminOnly, c.syncZohoClients);
router.get('/clients/:id', ...adminOnly, c.getZohoClientById);

// ─── Vendor Master ────────────────────────────────────────────────────────────
router.get('/vendors/stats', ...adminOnly, c.getZohoVendorStats);
router.get('/vendors', ...adminOnly, c.getZohoVendors);
router.post('/vendors/sync', ...adminOnly, c.syncZohoVendors);
router.get('/vendors/:id', ...adminOnly, c.getZohoVendorById);

// ─── Item Master ──────────────────────────────────────────────────────────────
router.get('/items/stats', ...adminOnly, c.getZohoItemStats);
router.get('/items', ...adminOnly, c.getZohoItems);
router.post('/items/sync', ...adminOnly, c.syncZohoItems);
router.get('/items/:id', ...adminOnly, c.getZohoItemById);

// ─── Client Mapping — static routes BEFORE :id param ─────────────────────────
router.get('/client-mappings/unmapped', ...adminOnly, c.getUnmappedClients);
router.get('/client-mappings/suggestions/:clientId', ...adminOnly, c.suggestClientMatches);
router.get('/client-mappings', ...adminOnly, c.getClientMappings);
router.post('/client-mappings', ...adminOnly, c.createClientMapping);
router.put('/client-mappings/:id', ...adminOnly, c.updateClientMapping);
router.delete('/client-mappings/:id', ...adminOnly, c.removeClientMapping);

// ─── Vendor Mapping — static routes BEFORE :id param ─────────────────────────
router.get('/vendor-mappings/unmapped', ...adminOnly, c.getUnmappedVendors);
router.get('/vendor-mappings/suggestions/:vendorId', ...adminOnly, c.suggestVendorMatches);
router.get('/vendor-mappings', ...adminOnly, c.getVendorMappings);
router.post('/vendor-mappings', ...adminOnly, c.createVendorMapping);
router.put('/vendor-mappings/:id', ...adminOnly, c.updateVendorMapping);
router.delete('/vendor-mappings/:id', ...adminOnly, c.removeVendorMapping);

// ─── Product Mapping — static routes BEFORE :id param ────────────────────────
router.get('/product-mappings/stats', ...adminOnly, c.getProductMappingStats);
router.get('/product-mappings/suggestions/:productId', ...adminOnly, c.suggestZohoItemsForProduct);
router.get('/product-mappings/products/search', ...adminOnly, c.searchTradeNxtProducts);
router.get('/product-mappings', ...adminOnly, c.getProductMappings);
router.post('/product-mappings', ...adminOnly, c.createProductMapping);
router.put('/product-mappings/:id', ...adminOnly, c.updateProductMapping);
router.delete('/product-mappings/:id', ...adminOnly, c.removeProductMapping);

// ─── Invoice Sync ─────────────────────────────────────────────────────────────
router.get('/invoice-sync/stats', ...adminOnly, c.getInvoiceSyncStats);
router.get('/invoice-sync/customer-invoices', ...adminOnly, c.getCustomerInvoices);
router.get('/invoice-sync/vendor-bills', ...adminOnly, c.getVendorBills);
router.post('/invoice-sync/customer-invoices/:id/sync', ...adminOnly, c.syncCustomerInvoice);
router.post('/invoice-sync/vendor-bills/:id/sync', ...adminOnly, c.syncVendorBill);
router.get('/invoice-sync/:id/history', ...adminOnly, c.getSyncHistory);

module.exports = router;
