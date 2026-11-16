/**
 * zohoBooksController.js
 * All Zoho Books integration endpoints.
 * Security: tokens never returned to frontend, CSRF state validated, secrets never logged.
 */
const crypto = require('crypto');
const { testConnection } = require('../services/zohoApiClient');
const { syncContacts, syncItems } = require('../services/zohoMasterSyncService');
const {
  getClientMappings, createClientMapping, updateClientMapping, removeClientMapping,
  suggestClientMatches, getVendorMappings, createVendorMapping, updateVendorMapping,
  removeVendorMapping, suggestVendorMatches,
} = require('../services/zohoMappingService');
const {
  getProductMappings, getMappingStats, createProductMapping, updateProductMapping,
  removeProductMapping, suggestZohoItemsForProduct,
} = require('../services/zohoProductMappingService');
const {
  syncCustomerInvoice, syncVendorBill,
  getCustomerInvoicesForSync, getVendorBillsForSync, getSyncHistory,
} = require('../services/zohoInvoiceSyncService');
const ZohoContact = require('../models/ZohoContact');
const ZohoItem = require('../models/ZohoItem');
const ZohoConfig = require('../models/ZohoConfig');
const ZohoClientMapping = require('../models/ZohoClientMapping');
const ZohoVendorMapping = require('../models/ZohoVendorMapping');
const ZohoProductMapping = require('../models/ZohoProductMapping');
const ZohoInvoiceSync = require('../models/ZohoInvoiceSync');
const Customer = require('../models/Customer');
const Vendor = require('../models/Vendor');
const Product = require('../models/Product');

function userId(req) { return req.user?._id || req.user?.id || null; }

function handleError(res, err) {
  const status = err.statusCode || 500;
  // Never expose internal stack traces, Zoho error details, or credentials to frontend
  res.status(status).json({
    success: false,
    error: err.message || 'An unexpected error occurred.',
    code: err.zohoCode || null,
    ...(err.unmappedItems ? { unmappedItems: err.unmappedItems } : {}),
  });
}

// ─── OAuth state store (in-memory, short-lived) ───────────────────────────────
// In production with multiple instances, use Redis or DB-backed state store.
const _oauthStates = new Map();
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function generateOAuthState() {
  const state = crypto.randomBytes(32).toString('hex');
  _oauthStates.set(state, Date.now());
  // Clean up expired states
  for (const [k, ts] of _oauthStates) {
    if (Date.now() - ts > OAUTH_STATE_TTL_MS) _oauthStates.delete(k);
  }
  return state;
}

function validateOAuthState(state) {
  if (!state || !_oauthStates.has(state)) return false;
  const ts = _oauthStates.get(state);
  _oauthStates.delete(state); // single-use
  return Date.now() - ts <= OAUTH_STATE_TTL_MS;
}

// ─── Token encryption helpers ─────────────────────────────────────────────────
// Uses AES-256-GCM. Key must be 32 bytes hex in ZOHO_TOKEN_ENCRYPTION_KEY env var.
// If key is not set, tokens are stored unencrypted (acceptable for dev, not production).

function getEncryptionKey() {
  const key = process.env.ZOHO_TOKEN_ENCRYPTION_KEY;
  if (!key || key.length < 64) return null; // 32 bytes = 64 hex chars
  return Buffer.from(key, 'hex');
}

function encryptToken(plaintext) {
  const key = getEncryptionKey();
  if (!key || !plaintext) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptToken(stored) {
  if (!stored || !stored.startsWith('enc:')) return stored;
  const key = getEncryptionKey();
  if (!key) return stored; // can't decrypt without key
  try {
    const parts = stored.split(':');
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const encrypted = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return decipher.update(encrypted) + decipher.final('utf8');
  } catch {
    return null; // decryption failed — treat as invalid token
  }
}

// ─── Connection ───────────────────────────────────────────────────────────────

exports.getConnection = async (req, res) => {
  try {
    const config = await ZohoConfig.findOne({ isActive: true })
      .select('-refreshToken -accessToken -accessTokenExpiresAt') // never return tokens
      .lean();

    const isConfigured = !!(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET &&
      (process.env.ZOHO_REFRESH_TOKEN || config?.refreshToken));

    res.json({ success: true, data: config ? { ...config, isConfigured } : { isConfigured } });
  } catch (err) { handleError(res, err); }
};

exports.testConnection = async (req, res) => {
  try {
    const orgs = await testConnection();
    const org = orgs.find(o => o.organization_id === process.env.ZOHO_ORGANIZATION_ID) || orgs[0];

    if (org) {
      await ZohoConfig.findOneAndUpdate(
        { isActive: true },
        { organizationId: org.organization_id, organizationName: org.name, lastConnectedAt: new Date(), lastConnectionError: null },
        { upsert: true, new: true }
      );
    }

    res.json({
      success: true,
      data: {
        connected: true,
        organizationName: org?.name,
        organizationId: org?.organization_id,
        apiDomain: process.env.ZOHO_API_DOMAIN || 'https://www.zohoapis.in',
        accountsUrl: process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in',
        testedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    await ZohoConfig.updateOne({ isActive: true }, { lastConnectionError: err.message }).catch(() => {});
    handleError(res, err);
  }
};

// GET /api/v1/zoho/auth — generates authorization URL with CSRF state
exports.getAuthUrl = (req, res) => {
  const { ZOHO_CLIENT_ID, ZOHO_REDIRECT_URI, ZOHO_ACCOUNTS_URL } = process.env;
  if (!ZOHO_CLIENT_ID || !ZOHO_REDIRECT_URI) {
    return res.status(503).json({ success: false, error: 'ZOHO_CLIENT_ID and ZOHO_REDIRECT_URI must be configured.' });
  }
  const accountsUrl = ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
  const state = generateOAuthState();
  const scopes = [
    'ZohoBooks.settings.READ',
    'ZohoBooks.contacts.READ',
    'ZohoBooks.items.READ',
    'ZohoBooks.invoices.READ',
    'ZohoBooks.invoices.CREATE',
    'ZohoBooks.bills.READ',
    'ZohoBooks.bills.CREATE',
  ].join(',');

  const url = `${accountsUrl}/oauth/v2/auth?` +
    `scope=${encodeURIComponent(scopes)}&` +
    `client_id=${encodeURIComponent(ZOHO_CLIENT_ID)}&` +
    `response_type=code&` +
    `redirect_uri=${encodeURIComponent(ZOHO_REDIRECT_URI)}&` +
    `access_type=offline&` +
    `state=${state}`;

  res.json({ success: true, data: { authUrl: url } });
};

// GET /api/v1/zoho/auth/callback — OAuth callback with CSRF validation
exports.oauthCallback = async (req, res) => {
  try {
    const { code, state, error: oauthError, error_description } = req.query;

    // Handle OAuth errors from Zoho
    if (oauthError) {
      return res.status(400).json({
        success: false,
        error: `Zoho OAuth error: ${oauthError}${error_description ? ` — ${error_description}` : ''}`,
      });
    }

    if (!code) return res.status(400).json({ success: false, error: 'Authorization code missing.' });

    // CSRF state validation
    if (!validateOAuthState(state)) {
      return res.status(400).json({ success: false, error: 'Invalid or expired OAuth state. Please restart the authorization flow.' });
    }

    const { ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REDIRECT_URI } = process.env;
    if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REDIRECT_URI) {
      return res.status(503).json({ success: false, error: 'Zoho OAuth credentials not configured.' });
    }

    const accountsUrl = process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
    const axios = require('axios');
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: ZOHO_CLIENT_ID,
      client_secret: ZOHO_CLIENT_SECRET,
      redirect_uri: ZOHO_REDIRECT_URI,
      code,
    });

    const tokenRes = await axios.post(`${accountsUrl}/oauth/v2/token`, params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
    });

    const data = tokenRes.data;
    if (!data.refresh_token) {
      return res.status(400).json({
        success: false,
        error: `OAuth token exchange failed: ${data.error || 'no refresh_token returned. Ensure access_type=offline was set.'}`,
      });
    }

    // Encrypt refresh token before storing
    const encryptedRefreshToken = encryptToken(data.refresh_token);
    const orgId = process.env.ZOHO_ORGANIZATION_ID || 'pending';

    await ZohoConfig.findOneAndUpdate(
      { organizationId: orgId },
      {
        organizationId: orgId,
        refreshToken: encryptedRefreshToken,
        apiDomain: data.api_domain || process.env.ZOHO_API_DOMAIN || 'https://www.zohoapis.in',
        accountsUrl,
        isActive: true,
        lastConnectedAt: new Date(),
        lastConnectionError: null,
      },
      { upsert: true, new: true }
    );

    // NEVER return the refresh token to the frontend in any environment
    // The token is now stored in the database (encrypted if key is configured)
    // Instruct the user to set ZOHO_REFRESH_TOKEN in their .env if they prefer env-var storage
    res.json({
      success: true,
      message: 'Zoho authorization successful. The refresh token has been stored securely. ' +
        'You can now test the connection from the Zoho Books settings page.',
    });
  } catch (err) { handleError(res, err); }
};

// ─── Client Master ────────────────────────────────────────────────────────────

exports.getZohoClientStats = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });
    const base = { organizationId: orgId, contactType: 'customer' };
    const [total, active, gstRegistered, mappedIds] = await Promise.all([
      ZohoContact.countDocuments(base),
      ZohoContact.countDocuments({ ...base, status: 'active' }),
      ZohoContact.countDocuments({ ...base, gstNo: { $ne: '' } }),
      ZohoClientMapping.distinct('zohoContactId', { organizationId: orgId, status: 'active' }),
    ]);
    res.json({ success: true, data: { total, active, gstRegistered, mapped: mappedIds.length, unmapped: total - mappedIds.length } });
  } catch (err) { handleError(res, err); }
};

exports.getZohoClients = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, currency, gstTreatment } = req.query;
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });

    const filter = { organizationId: orgId, contactType: 'customer' };
    if (status) filter.status = status;
    if (currency) filter.currencyCode = currency;
    if (gstTreatment) filter.gstTreatment = gstTreatment;
    if (search) {
      filter.$or = [
        { contactName: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { gstNo: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [contacts, total] = await Promise.all([
      ZohoContact.find(filter).select('-customFields').sort({ contactName: 1 })
        .skip((+page - 1) * +limit).limit(+limit).lean(),
      ZohoContact.countDocuments(filter),
    ]);

    // Attach mapping status
    const zohoIds = contacts.map(c => c.zohoContactId);
    const mappedZohoIds = new Set(
      (await ZohoClientMapping.distinct('zohoContactId', { organizationId: orgId, status: 'active', zohoContactId: { $in: zohoIds } }))
    );
    const enriched = contacts.map(c => ({ ...c, isMapped: mappedZohoIds.has(c.zohoContactId) }));

    res.json({ success: true, data: enriched, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

exports.getZohoVendorStats = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });
    const base = { organizationId: orgId, contactType: 'vendor' };
    const [total, active, gstRegistered, mappedIds] = await Promise.all([
      ZohoContact.countDocuments(base),
      ZohoContact.countDocuments({ ...base, status: 'active' }),
      ZohoContact.countDocuments({ ...base, gstNo: { $ne: '' } }),
      ZohoVendorMapping.distinct('zohoContactId', { organizationId: orgId, status: 'active' }),
    ]);
    res.json({ success: true, data: { total, active, gstRegistered, mapped: mappedIds.length, unmapped: total - mappedIds.length } });
  } catch (err) { handleError(res, err); }
};

exports.syncZohoClients = async (req, res) => {
  try {
    const result = await syncContacts('customer');
    res.json({ success: true, data: result, message: `Synced ${result.fetched} clients from Zoho Books.` });
  } catch (err) { handleError(res, err); }
};

exports.getZohoClientById = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const contact = await ZohoContact.findOne({ organizationId: orgId, zohoContactId: req.params.id }).lean();
    if (!contact) return res.status(404).json({ success: false, error: 'Client not found.' });
    res.json({ success: true, data: contact });
  } catch (err) { handleError(res, err); }
};

// ─── Vendor Master ────────────────────────────────────────────────────────────

exports.getZohoVendors = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, gstTreatment } = req.query;
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });

    const filter = { organizationId: orgId, contactType: 'vendor' };
    if (status) filter.status = status;
    if (gstTreatment) filter.gstTreatment = gstTreatment;
    if (search) {
      filter.$or = [
        { contactName: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { gstNo: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [contacts, total] = await Promise.all([
      ZohoContact.find(filter).select('-customFields').sort({ contactName: 1 })
        .skip((+page - 1) * +limit).limit(+limit).lean(),
      ZohoContact.countDocuments(filter),
    ]);

    const zohoIds = contacts.map(c => c.zohoContactId);
    const mappedZohoIds = new Set(
      (await ZohoVendorMapping.distinct('zohoContactId', { organizationId: orgId, status: 'active', zohoContactId: { $in: zohoIds } }))
    );
    const enriched = contacts.map(c => ({ ...c, isMapped: mappedZohoIds.has(c.zohoContactId) }));

    res.json({ success: true, data: enriched, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

exports.syncZohoVendors = async (req, res) => {
  try {
    const result = await syncContacts('vendor');
    res.json({ success: true, data: result, message: `Synced ${result.fetched} vendors from Zoho Books.` });
  } catch (err) { handleError(res, err); }
};

exports.getZohoVendorById = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const contact = await ZohoContact.findOne({ organizationId: orgId, zohoContactId: req.params.id }).lean();
    if (!contact) return res.status(404).json({ success: false, error: 'Vendor not found.' });
    res.json({ success: true, data: contact });
  } catch (err) { handleError(res, err); }
};

// ─── Item Master ──────────────────────────────────────────────────────────────

exports.getZohoItemStats = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });
    const base = { organizationId: orgId };
    const [total, active, taxable, mappedIds] = await Promise.all([
      ZohoItem.countDocuments(base),
      ZohoItem.countDocuments({ ...base, status: 'active' }),
      ZohoItem.countDocuments({ ...base, $or: [{ taxId: { $ne: '' } }, { taxPercentage: { $gt: 0 } }] }),
      ZohoProductMapping.distinct('zohoItemId', { organizationId: orgId, status: 'active' }),
    ]);
    res.json({ success: true, data: { total, active, taxable, mapped: mappedIds.length, unmapped: total - mappedIds.length } });
  } catch (err) { handleError(res, err); }
};

exports.getZohoItems = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, itemType, status, productType } = req.query;
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });

    const filter = { organizationId: orgId };
    if (itemType) filter.itemType = itemType;
    if (status) filter.status = status;
    if (productType) filter.productType = productType;
    if (search) {
      filter.$or = [
        { itemName: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { hsnOrSac: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      ZohoItem.find(filter).select('-customFields').sort({ itemName: 1 })
        .skip((+page - 1) * +limit).limit(+limit).lean(),
      ZohoItem.countDocuments(filter),
    ]);

    const zohoItemIds = items.map(i => i.zohoItemId);
    const mappedZohoItemIds = new Set(
      (await ZohoProductMapping.distinct('zohoItemId', { organizationId: orgId, status: 'active', zohoItemId: { $in: zohoItemIds } }))
    );
    const enriched = items.map(i => ({ ...i, isMapped: mappedZohoItemIds.has(i.zohoItemId) }));

    res.json({ success: true, data: enriched, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

exports.syncZohoItems = async (req, res) => {
  try {
    const result = await syncItems();
    res.json({ success: true, data: result, message: `Synced ${result.fetched} items from Zoho Books.` });
  } catch (err) { handleError(res, err); }
};

exports.getZohoItemById = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const item = await ZohoItem.findOne({ organizationId: orgId, zohoItemId: req.params.id }).lean();
    if (!item) return res.status(404).json({ success: false, error: 'Item not found.' });
    res.json({ success: true, data: item });
  } catch (err) { handleError(res, err); }
};

// ─── Client Mapping ───────────────────────────────────────────────────────────

exports.getClientMappings = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status } = req.query;
    const result = await getClientMappings({ page: +page, limit: +limit, search, status });
    res.json({ success: true, ...result });
  } catch (err) { handleError(res, err); }
};

exports.createClientMapping = async (req, res) => {
  try {
    const { tradeNxtClientId, tradeNxtBranchId, zohoContactId, notes } = req.body;
    if (!tradeNxtClientId || !zohoContactId) {
      return res.status(400).json({ success: false, error: 'tradeNxtClientId and zohoContactId are required.' });
    }
    const mapping = await createClientMapping({ tradeNxtClientId, tradeNxtBranchId, zohoContactId, notes, userId: userId(req) });
    res.status(201).json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.updateClientMapping = async (req, res) => {
  try {
    const mapping = await updateClientMapping(req.params.id, { ...req.body, userId: userId(req) });
    res.json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.removeClientMapping = async (req, res) => {
  try {
    await removeClientMapping(req.params.id, userId(req));
    res.json({ success: true, message: 'Mapping removed.' });
  } catch (err) { handleError(res, err); }
};

exports.suggestClientMatches = async (req, res) => {
  try {
    const suggestions = await suggestClientMatches(req.params.clientId);
    res.json({ success: true, data: suggestions });
  } catch (err) { handleError(res, err); }
};

exports.getUnmappedClients = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const { page = 1, limit = 20, search } = req.query;
    const mappedIds = await ZohoClientMapping.distinct('tradeNxtClientId', { organizationId: orgId, status: 'active' });
    const filter = { _id: { $nin: mappedIds }, customerType: 'main_admin', isActive: true };
    if (search) filter.companyName = { $regex: search, $options: 'i' };
    const [customers, total] = await Promise.all([
      Customer.find(filter).select('companyName customerCode gstin contactDetails').skip((+page - 1) * +limit).limit(+limit).lean(),
      Customer.countDocuments(filter),
    ]);
    res.json({ success: true, data: customers, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

// ─── Vendor Mapping ───────────────────────────────────────────────────────────

exports.getVendorMappings = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const result = await getVendorMappings({ page: +page, limit: +limit, status });
    res.json({ success: true, ...result });
  } catch (err) { handleError(res, err); }
};

exports.createVendorMapping = async (req, res) => {
  try {
    const { tradeNxtVendorId, zohoContactId, notes } = req.body;
    if (!tradeNxtVendorId || !zohoContactId) {
      return res.status(400).json({ success: false, error: 'tradeNxtVendorId and zohoContactId are required.' });
    }
    const mapping = await createVendorMapping({ tradeNxtVendorId, zohoContactId, notes, userId: userId(req) });
    res.status(201).json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.updateVendorMapping = async (req, res) => {
  try {
    const mapping = await updateVendorMapping(req.params.id, { ...req.body, userId: userId(req) });
    res.json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.removeVendorMapping = async (req, res) => {
  try {
    await removeVendorMapping(req.params.id, userId(req));
    res.json({ success: true, message: 'Mapping removed.' });
  } catch (err) { handleError(res, err); }
};

exports.suggestVendorMatches = async (req, res) => {
  try {
    const suggestions = await suggestVendorMatches(req.params.vendorId);
    res.json({ success: true, data: suggestions });
  } catch (err) { handleError(res, err); }
};

exports.getUnmappedVendors = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const { page = 1, limit = 20, search } = req.query;
    const mappedIds = await ZohoVendorMapping.distinct('tradeNxtVendorId', { organizationId: orgId, status: 'active' });
    const filter = { _id: { $nin: mappedIds }, isActive: true };
    if (search) filter.companyName = { $regex: search, $options: 'i' };
    const [vendors, total] = await Promise.all([
      Vendor.find(filter).select('companyName vendorCode gstin contactPerson').skip((+page - 1) * +limit).limit(+limit).lean(),
      Vendor.countDocuments(filter),
    ]);
    res.json({ success: true, data: vendors, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

// ─── Product Mapping ──────────────────────────────────────────────────────────

exports.getProductMappings = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, filter = 'all' } = req.query;
    const result = await getProductMappings({ page: +page, limit: +limit, search, filter });
    res.json({ success: true, ...result });
  } catch (err) { handleError(res, err); }
};

exports.getProductMappingStats = async (req, res) => {
  try {
    const stats = await getMappingStats();
    res.json({ success: true, data: stats });
  } catch (err) { handleError(res, err); }
};

exports.createProductMapping = async (req, res) => {
  try {
    const { tradeNxtProductId, zohoItemId, notes } = req.body;
    if (!tradeNxtProductId || !zohoItemId) {
      return res.status(400).json({ success: false, error: 'tradeNxtProductId and zohoItemId are required.' });
    }
    const mapping = await createProductMapping({ tradeNxtProductId, zohoItemId, notes, userId: userId(req) });
    res.status(201).json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.updateProductMapping = async (req, res) => {
  try {
    const mapping = await updateProductMapping(req.params.id, { ...req.body, userId: userId(req) });
    res.json({ success: true, data: mapping });
  } catch (err) { handleError(res, err); }
};

exports.removeProductMapping = async (req, res) => {
  try {
    await removeProductMapping(req.params.id, userId(req));
    res.json({ success: true, message: 'Product mapping removed.' });
  } catch (err) { handleError(res, err); }
};

exports.suggestZohoItemsForProduct = async (req, res) => {
  try {
    const suggestions = await suggestZohoItemsForProduct(req.params.productId);
    res.json({ success: true, data: suggestions });
  } catch (err) { handleError(res, err); }
};

// Search TradeNXT products (for mapping modal)
exports.searchTradeNxtProducts = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const filter = { isActive: true };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
      ];
    }
    const [products, total] = await Promise.all([
      Product.find(filter).select('name sku pricing.hsnCode pricing.gstRate').sort({ name: 1 })
        .skip((+page - 1) * +limit).limit(+limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, data: products, pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
  } catch (err) { handleError(res, err); }
};

// ─── Invoice Sync ─────────────────────────────────────────────────────────────

exports.getInvoiceSyncStats = async (req, res) => {
  try {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    if (!orgId) return res.status(503).json({ success: false, error: 'ZOHO_ORGANIZATION_ID not configured.' });
    const Invoice = require('../models/Invoice');
    const [totalInvoices, totalBills, synced, failed, unknown, syncing] = await Promise.all([
      Invoice.countDocuments({ isVendorInvoice: { $ne: true } }),
      Invoice.countDocuments({ isVendorInvoice: true }),
      ZohoInvoiceSync.countDocuments({ organizationId: orgId, syncStatus: 'synced' }),
      ZohoInvoiceSync.countDocuments({ organizationId: orgId, syncStatus: 'failed' }),
      ZohoInvoiceSync.countDocuments({ organizationId: orgId, syncStatus: 'unknown' }),
      ZohoInvoiceSync.countDocuments({ organizationId: orgId, syncStatus: 'syncing' }),
    ]);
    const total = totalInvoices + totalBills;
    const notSynced = total - synced - failed - unknown - syncing;
    res.json({
      success: true,
      data: {
        total,
        totalInvoices,
        totalBills,
        synced,
        failed,
        unknown,
        syncing,
        notSynced: Math.max(0, notSynced),
        pending: Math.max(0, notSynced),
      },
    });
  } catch (err) { handleError(res, err); }
};

exports.getCustomerInvoices = async (req, res) => {
  try {
    const { page = 1, limit = 20, syncStatus, search, startDate, endDate } = req.query;
    const result = await getCustomerInvoicesForSync({ page: +page, limit: +limit, syncStatus, search, startDate, endDate });
    res.json({ success: true, ...result });
  } catch (err) { handleError(res, err); }
};

exports.getVendorBills = async (req, res) => {
  try {
    const { page = 1, limit = 20, syncStatus, search, startDate, endDate } = req.query;
    const result = await getVendorBillsForSync({ page: +page, limit: +limit, syncStatus, search, startDate, endDate });
    res.json({ success: true, ...result });
  } catch (err) { handleError(res, err); }
};

exports.syncCustomerInvoice = async (req, res) => {
  try {
    const result = await syncCustomerInvoice(req.params.id, userId(req));
    res.json({ success: true, data: result });
  } catch (err) { handleError(res, err); }
};

exports.syncVendorBill = async (req, res) => {
  try {
    const result = await syncVendorBill(req.params.id, userId(req));
    res.json({ success: true, data: result });
  } catch (err) { handleError(res, err); }
};

exports.getSyncHistory = async (req, res) => {
  try {
    const history = await getSyncHistory(req.params.id);
    res.json({ success: true, data: history });
  } catch (err) { handleError(res, err); }
};
