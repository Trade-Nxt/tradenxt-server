/**
 * zohoSecurity.test.js
 * Tests for OAuth security, token handling, and duplicate prevention.
 * All Zoho API calls are mocked — no real credentials required.
 */
const crypto = require('crypto');

// ─── Token encryption tests ───────────────────────────────────────────────────

describe('Token encryption', () => {
  const VALID_KEY = crypto.randomBytes(32).toString('hex');

  function encryptToken(plaintext, key) {
    if (!key || !plaintext) return plaintext;
    const keyBuf = Buffer.from(key, 'hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  function decryptToken(stored, key) {
    if (!stored || !stored.startsWith('enc:')) return stored;
    if (!key || key.length < 64) return stored;
    try {
      const keyBuf = Buffer.from(key, 'hex');
      const parts = stored.split(':');
      const iv = Buffer.from(parts[1], 'hex');
      const tag = Buffer.from(parts[2], 'hex');
      const encrypted = Buffer.from(parts[3], 'hex');
      const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
      decipher.setAuthTag(tag);
      return decipher.update(encrypted) + decipher.final('utf8');
    } catch { return null; }
  }

  test('encrypts and decrypts refresh token correctly', () => {
    const token = '1000.abc123def456.xyz789';
    const encrypted = encryptToken(token, VALID_KEY);
    expect(encrypted).toMatch(/^enc:/);
    expect(encrypted).not.toContain(token);
    const decrypted = decryptToken(encrypted, VALID_KEY);
    expect(decrypted).toBe(token);
  });

  test('encrypted token does not contain plaintext', () => {
    const token = 'super-secret-refresh-token';
    const encrypted = encryptToken(token, VALID_KEY);
    expect(encrypted).not.toContain('super-secret');
  });

  test('decryption fails with wrong key', () => {
    const token = 'my-token';
    const encrypted = encryptToken(token, VALID_KEY);
    const wrongKey = crypto.randomBytes(32).toString('hex');
    const result = decryptToken(encrypted, wrongKey);
    expect(result).toBeNull();
  });

  test('returns plaintext unchanged if not encrypted prefix', () => {
    const plain = 'plain-token-no-prefix';
    expect(decryptToken(plain, VALID_KEY)).toBe(plain);
  });

  test('returns stored value if no key configured', () => {
    const encrypted = encryptToken('token', VALID_KEY);
    expect(decryptToken(encrypted, null)).toBe(encrypted);
  });
});

// ─── OAuth state / CSRF tests ─────────────────────────────────────────────────

describe('OAuth CSRF state', () => {
  const states = new Map();
  const TTL = 10 * 60 * 1000;

  function generateState() {
    const state = crypto.randomBytes(32).toString('hex');
    states.set(state, Date.now());
    return state;
  }

  function validateState(state) {
    if (!state || !states.has(state)) return false;
    const ts = states.get(state);
    states.delete(state); // single-use
    return Date.now() - ts <= TTL;
  }

  test('valid state passes validation', () => {
    const state = generateState();
    expect(validateState(state)).toBe(true);
  });

  test('state is single-use', () => {
    const state = generateState();
    expect(validateState(state)).toBe(true);
    expect(validateState(state)).toBe(false); // second use fails
  });

  test('unknown state fails validation', () => {
    expect(validateState('random-unknown-state')).toBe(false);
  });

  test('empty state fails validation', () => {
    expect(validateState('')).toBe(false);
    expect(validateState(null)).toBe(false);
    expect(validateState(undefined)).toBe(false);
  });

  test('state is 64 hex chars (32 bytes)', () => {
    const state = generateState();
    expect(state).toMatch(/^[0-9a-f]{64}$/);
  });
});

// ─── ZohoInvoiceSync duplicate prevention ─────────────────────────────────────

describe('ZohoInvoiceSync duplicate prevention', () => {
  const mongoose = require('mongoose');
  const ZohoInvoiceSync = require('../src/models/ZohoInvoiceSync');

  const ORG_ID = 'dup-test-org';
  const INVOICE_ID = new mongoose.Types.ObjectId();

  test('unique index prevents two sync records for same invoice+org+type', async () => {
    await ZohoInvoiceSync.create({
      tradeNxtInvoiceId: INVOICE_ID,
      tradeNxtInvoiceNumber: 'INV-001',
      organizationId: ORG_ID,
      documentType: 'customer_invoice',
      syncStatus: 'not_synced',
    });

    await expect(
      ZohoInvoiceSync.create({
        tradeNxtInvoiceId: INVOICE_ID,
        tradeNxtInvoiceNumber: 'INV-001',
        organizationId: ORG_ID,
        documentType: 'customer_invoice',
        syncStatus: 'not_synced',
      })
    ).rejects.toThrow();
  });

  test('same invoice can have separate records for customer_invoice and vendor_bill', async () => {
    const invoiceId = new mongoose.Types.ObjectId();
    await ZohoInvoiceSync.create({
      tradeNxtInvoiceId: invoiceId,
      tradeNxtInvoiceNumber: 'INV-002',
      organizationId: ORG_ID,
      documentType: 'customer_invoice',
      syncStatus: 'not_synced',
    });
    const r2 = await ZohoInvoiceSync.create({
      tradeNxtInvoiceId: invoiceId,
      tradeNxtInvoiceNumber: 'INV-002',
      organizationId: ORG_ID,
      documentType: 'vendor_bill',
      syncStatus: 'not_synced',
    });
    expect(r2).toBeTruthy();
  });

  test('atomic lock prevents concurrent syncing', async () => {
    const invoiceId = new mongoose.Types.ObjectId();
    await ZohoInvoiceSync.create({
      tradeNxtInvoiceId: invoiceId,
      tradeNxtInvoiceNumber: 'INV-003',
      organizationId: ORG_ID,
      documentType: 'customer_invoice',
      syncStatus: 'not_synced',
    });

    // First lock succeeds
    const locked1 = await ZohoInvoiceSync.findOneAndUpdate(
      { tradeNxtInvoiceId: invoiceId, organizationId: ORG_ID, documentType: 'customer_invoice', syncStatus: { $in: ['not_synced', 'failed', 'unknown'] } },
      { syncStatus: 'syncing' },
      { new: true }
    );
    expect(locked1).toBeTruthy();
    expect(locked1.syncStatus).toBe('syncing');

    // Second lock fails (already syncing)
    const locked2 = await ZohoInvoiceSync.findOneAndUpdate(
      { tradeNxtInvoiceId: invoiceId, organizationId: ORG_ID, documentType: 'customer_invoice', syncStatus: { $in: ['not_synced', 'failed', 'unknown'] } },
      { syncStatus: 'syncing' },
      { new: true }
    );
    expect(locked2).toBeNull();
  });
});

// ─── API client error normalization ──────────────────────────────────────────

describe('zohoApiClient error normalization', () => {
  test('missing credentials produce actionable error', async () => {
    const savedClientId = process.env.ZOHO_CLIENT_ID;
    const savedSecret = process.env.ZOHO_CLIENT_SECRET;
    delete process.env.ZOHO_CLIENT_ID;
    delete process.env.ZOHO_CLIENT_SECRET;
    delete process.env.ZOHO_REFRESH_TOKEN;
    delete process.env.ZOHO_ORGANIZATION_ID;

    const { getAccessToken } = require('../src/services/zohoApiClient');
    await expect(getAccessToken(true)).rejects.toMatchObject({
      zohoCode: expect.stringMatching(/ZOHO_CREDENTIALS_MISSING|ZOHO_NOT_CONFIGURED|ZOHO_REFRESH_TOKEN_MISSING/),
    });

    process.env.ZOHO_CLIENT_ID = savedClientId;
    process.env.ZOHO_CLIENT_SECRET = savedSecret;
  });
});
