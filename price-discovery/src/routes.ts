import type { Router } from 'express'
import { getCatalogue } from './controllers/catalogueController.js'
import { startRfq, verifyRfq } from './controllers/rfqController.js'
import {
  idempotencyGuard,
  optionalIdempotencyGuard,
} from './middleware/idempotency.js'
import { adminRoutes } from './controllers/adminController.js'
import { rateLimit } from './middleware/rateLimit.js'

export function routes(r: Router) {
  r.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'price-discovery' })
  })
  // Per-IP sliding windows (gap #1). Mounted first on each route so a
  // rejected request costs nothing downstream. /health is deliberately
  // unlimited — uptime probes must never be throttled.
  r.get('/catalogue', rateLimit('/catalogue'), getCatalogue)
  r.post('/rfq/start', rateLimit('/rfq/start'), idempotencyGuard, startRfq)
  // Optional guard: RfqVerifyRequest.idempotencyKey is not sent by the
  // frontend yet, and requiring it here would reject every current
  // client. Swap to idempotencyGuard once Arin ships it.
  r.post('/rfq/verify', rateLimit('/rfq/verify'), optionalIdempotencyGuard, verifyRfq)

  // Admin review panel (Package B) — mounted under /admin.
  adminRoutes(r)
}
