const mongoose = require('mongoose');

// Stores Zoho OAuth tokens and org config — one document per Zoho organization.
// Access tokens are short-lived; refresh token is the persistent credential.
// NEVER expose this collection to frontend APIs.
const zohoConfigSchema = new mongoose.Schema({
  organizationId: { type: String, required: true, unique: true },
  organizationName: { type: String, default: '' },
  // api_domain returned by Zoho token endpoint (e.g. https://www.zohoapis.in)
  apiDomain: { type: String, default: 'https://www.zohoapis.in' },
  // accounts server for token refresh (e.g. https://accounts.zoho.in)
  accountsUrl: { type: String, default: 'https://accounts.zoho.in' },
  // Encrypted at-rest via application-level logic; never returned to frontend
  refreshToken: { type: String, default: null },
  // Cached access token — regenerated on expiry; not persisted long-term
  accessToken: { type: String, default: null },
  accessTokenExpiresAt: { type: Date, default: null },
  // Connection health
  lastConnectedAt: { type: Date, default: null },
  lastConnectionError: { type: String, default: null },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('ZohoConfig', zohoConfigSchema);
