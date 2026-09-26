/**
 * Service-to-service auth for the Price Discovery integration endpoints.
 *
 * The price-discovery service (a separate TypeScript app) calls the
 * /api/v1/price-discovery/* routes machine-to-machine, with no human user.
 * It presents a long-lived bearer JWT signed with a DEDICATED secret.
 *
 * Two deliberate hardening choices (flagged in the handoff security review):
 *   1. jwt.verify is pinned to algorithms: ['HS256']. An unpinned verifier
 *      will accept whatever `alg` the token header claims — including 'none'
 *      or an RS/HS confusion — so it must be named explicitly.
 *   2. The secret is PD_SERVICE_JWT_SECRET and does NOT fall back to
 *      JWT_SECRET. Sharing the human-session secret with the service token
 *      means a misconfiguration silently reuses another system's key, and a
 *      leak of one becomes a leak of both. Missing secret = fail closed.
 *
 * This middleware is self-contained and does not modify or depend on the
 * existing `authenticate` middleware.
 */

const jwt = require('jsonwebtoken');

function serviceAuth(req, res, next) {
  const secret = process.env.PD_SERVICE_JWT_SECRET;

  // Fail closed: without a dedicated secret we cannot safely verify anything.
  if (!secret) {
    // eslint-disable-next-line no-console
    console.error('[price-discovery] PD_SERVICE_JWT_SECRET is not set — refusing all service requests');
    return res.status(503).json({ error: 'Service auth not configured' });
  }

  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No service token provided.' });
  }

  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    // Optional but cheap defence-in-depth: require an audience claim naming
    // this integration, so a token minted for something else can't be reused.
    if (decoded.aud && decoded.aud !== 'price-discovery') {
      return res.status(403).json({ error: 'Service token not valid for this audience.' });
    }
    req.service = { name: 'price-discovery', sub: decoded.sub || 'price-discovery' };
    return next();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[price-discovery] service token rejected:', err.message);
    return res.status(401).json({ error: 'Invalid service token.' });
  }
}

module.exports = { serviceAuth };
