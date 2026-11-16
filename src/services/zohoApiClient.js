/**
 * zohoApiClient.js
 * Centralized Zoho Books API client.
 * Handles: token refresh, org-id injection, retries, rate-limit backoff,
 * pagination helpers, and error normalization.
 * NEVER logs access tokens, refresh tokens, or client secrets.
 */
const axios = require('axios');
const crypto = require('crypto');
const ZohoConfig = require('../models/ZohoConfig');
const { logger } = require('../middleware/errorHandler');

// ─── Token decryption (mirrors controller encryption) ─────────────────────────
function decryptStoredToken(stored) {
  if (!stored || !stored.startsWith('enc:')) return stored;
  const key = process.env.ZOHO_TOKEN_ENCRYPTION_KEY;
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
  } catch {
    return null;
  }
}

// ─── In-process token cache (avoids DB round-trip on every request) ───────────
let _cachedToken = null;
let _cachedTokenExpiresAt = 0;
let _cachedOrgId = null;

// ─── Token management ─────────────────────────────────────────────────────────

async function getConfig() {
  const config = await ZohoConfig.findOne({ isActive: true }).lean();
  if (!config) throw zohoError('ZOHO_NOT_CONFIGURED', 'Zoho Books is not configured. Complete OAuth setup first.', 503);
  return config;
}

async function getAccessToken(forceRefresh = false) {
  // Use in-process cache first
  if (!forceRefresh && _cachedToken && Date.now() < _cachedTokenExpiresAt - 60_000) {
    return { token: _cachedToken, orgId: _cachedOrgId };
  }

  const { ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_ORGANIZATION_ID, ZOHO_ACCOUNTS_URL } = process.env;

  // Prefer env vars; fall back to DB config
  let refreshToken = ZOHO_REFRESH_TOKEN;
  let accountsUrl = ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
  let orgId = ZOHO_ORGANIZATION_ID;

  if (!refreshToken || !orgId) {
    const config = await getConfig();
    const rawToken = config.refreshToken;
    refreshToken = refreshToken || decryptStoredToken(rawToken);
    accountsUrl = accountsUrl || config.accountsUrl || 'https://accounts.zoho.in';
    orgId = orgId || config.organizationId;
  }

  if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET) {
    throw zohoError('ZOHO_CREDENTIALS_MISSING', 'ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET must be set in environment variables.', 503);
  }
  if (!refreshToken) {
    throw zohoError('ZOHO_REFRESH_TOKEN_MISSING', 'Zoho refresh token is not configured.', 503);
  }

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET,
    refresh_token: refreshToken,
  });

  let response;
  try {
    response = await axios.post(
      `${accountsUrl}/oauth/v2/token`,
      params.toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 15000 }
    );
  } catch (err) {
    throw zohoError('ZOHO_TOKEN_NETWORK_ERROR', `Token refresh network error: ${err.message}`, 503);
  }

  const data = response.data;
  if (data.error) {
    // Map Zoho OAuth errors to meaningful messages
    const msg = data.error === 'invalid_code' ? 'Refresh token is invalid or expired. Re-authorize Zoho.' :
                data.error === 'access_denied' ? 'Zoho OAuth access denied. Check scopes.' :
                `Zoho token error: ${data.error}`;
    throw zohoError('ZOHO_TOKEN_ERROR', msg, 401);
  }
  if (!data.access_token) {
    throw zohoError('ZOHO_TOKEN_MISSING', 'Zoho token response did not contain access_token.', 503);
  }

  _cachedToken = data.access_token;
  _cachedTokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  _cachedOrgId = orgId;

  // Persist last-connected timestamp (non-blocking)
  ZohoConfig.updateOne({ isActive: true }, {
    lastConnectedAt: new Date(),
    lastConnectionError: null,
    ...(data.api_domain ? { apiDomain: data.api_domain } : {}),
  }).catch(() => {});

  return { token: _cachedToken, orgId };
}

function invalidateTokenCache() {
  _cachedToken = null;
  _cachedTokenExpiresAt = 0;
}

// ─── Error factory ────────────────────────────────────────────────────────────

function zohoError(code, message, httpStatus = 500) {
  const err = new Error(message);
  err.zohoCode = code;
  err.statusCode = httpStatus;
  return err;
}

function normalizeZohoError(err, url) {
  if (err.zohoCode) return err; // already normalized

  if (err.response) {
    const { status, data } = err.response;
    const zohoMsg = data?.message || data?.error || `HTTP ${status}`;
    const zohoCode = data?.code;

    if (status === 401) return zohoError('ZOHO_UNAUTHORIZED', `Zoho authentication failed: ${zohoMsg}`, 401);
    if (status === 403) return zohoError('ZOHO_FORBIDDEN', `Zoho permission denied: ${zohoMsg}`, 403);
    if (status === 404) return zohoError('ZOHO_NOT_FOUND', `Zoho resource not found: ${zohoMsg}`, 404);
    if (status === 429) return zohoError('ZOHO_RATE_LIMITED', 'Zoho API rate limit exceeded. Retry after a delay.', 429);
    if (status >= 500) return zohoError('ZOHO_SERVER_ERROR', `Zoho server error: ${zohoMsg}`, 502);
    return zohoError(`ZOHO_HTTP_${status}`, `Zoho API error ${status}: ${zohoMsg}`, status);
  }

  if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
    return zohoError('ZOHO_TIMEOUT', `Zoho API request timed out: ${url}`, 504);
  }

  return zohoError('ZOHO_NETWORK_ERROR', `Zoho network error: ${err.message}`, 503);
}

// ─── Core request function ────────────────────────────────────────────────────

async function zohoRequest(method, path, { data = null, params = {}, retries = 2, isIdempotent = true } = {}) {
  let lastErr;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let token, orgId;
    try {
      ({ token, orgId } = await getAccessToken(attempt > 0));
    } catch (err) {
      throw err;
    }

    const apiDomain = process.env.ZOHO_API_DOMAIN || 'https://www.zohoapis.in';
    const url = `${apiDomain}/books/v3${path}`;
    const queryParams = { organization_id: orgId, ...params };

    logger.info(`[ZohoAPI] ${method.toUpperCase()} ${path}`, { attempt });

    try {
      const response = await axios({
        method,
        url,
        params: queryParams,
        data: data || undefined,
        headers: {
          Authorization: `Zoho-oauthtoken ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      });

      // Zoho returns HTTP 200 even for application-level errors
      const body = response.data;
      if (body.code !== undefined && body.code !== 0) {
        // code 57 = rate limit; code 401x = auth issues
        if (body.code === 57) throw zohoError('ZOHO_RATE_LIMITED', 'Zoho API rate limit exceeded.', 429);
        if (String(body.code).startsWith('401')) {
          invalidateTokenCache();
          throw zohoError('ZOHO_UNAUTHORIZED', `Zoho auth error [${body.code}]: ${body.message}`, 401);
        }
        throw zohoError(`ZOHO_APP_ERROR_${body.code}`, `Zoho error [${body.code}]: ${body.message}`, 400);
      }

      return body;
    } catch (err) {
      const normalized = normalizeZohoError(err, path);
      lastErr = normalized;

      // Retry logic: only for idempotent requests and retryable errors
      const isRetryable = ['ZOHO_RATE_LIMITED', 'ZOHO_SERVER_ERROR', 'ZOHO_TIMEOUT', 'ZOHO_NETWORK_ERROR', 'ZOHO_UNAUTHORIZED'].includes(normalized.zohoCode);
      const canRetry = isIdempotent && isRetryable && attempt < retries;

      if (normalized.zohoCode === 'ZOHO_UNAUTHORIZED') invalidateTokenCache();

      if (!canRetry) break;

      // Exponential backoff: 1s, 2s
      const delay = normalized.zohoCode === 'ZOHO_RATE_LIMITED' ? 5000 : (attempt + 1) * 1000;
      logger.warn(`[ZohoAPI] Retrying ${path} in ${delay}ms (attempt ${attempt + 1})`);
      await new Promise(r => setTimeout(r, delay));
    }
  }

  // Persist last error to config (non-blocking)
  ZohoConfig.updateOne({ isActive: true }, { lastConnectionError: lastErr.message }).catch(() => {});
  throw lastErr;
}

// ─── Pagination helper ────────────────────────────────────────────────────────

/**
 * Fetches all pages from a Zoho list endpoint.
 * @param {string} path - API path e.g. '/contacts'
 * @param {string} dataKey - key in response containing the array e.g. 'contacts'
 * @param {object} params - additional query params
 * @returns {Promise<Array>}
 */
async function fetchAllPages(path, dataKey, params = {}) {
  const results = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const response = await zohoRequest('GET', path, { params: { ...params, page, per_page: 200 } });
    const items = response[dataKey] || [];
    results.push(...items);

    // Zoho pagination: page_context.has_more_page
    hasMore = response.page_context?.has_more_page === true;
    page++;

    // Safety cap at 50 pages (10,000 records)
    if (page > 50) {
      logger.warn(`[ZohoAPI] fetchAllPages hit 50-page cap for ${path}`);
      break;
    }
  }

  return results;
}

// ─── Connection test ──────────────────────────────────────────────────────────

async function testConnection() {
  const response = await zohoRequest('GET', '/organizations', { retries: 0 });
  return response.organizations || [];
}

module.exports = { zohoRequest, fetchAllPages, testConnection, getAccessToken, invalidateTokenCache, zohoError };
