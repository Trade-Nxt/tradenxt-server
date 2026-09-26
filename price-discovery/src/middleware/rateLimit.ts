/**
 * Per-IP sliding-window rate limiting — gap #1.
 *
 * Mounted per route in routes.ts, so each route carries its own budget
 * and its own bucket. Keys are `ip:<addr>:<route>`, which keeps routes
 * isolated: exhausting /catalogue must not lock a buyer out of
 * /rfq/start.
 *
 * Fail-open. A store outage logs a warning and lets the request through
 * rather than 500ing a buyer mid-enquiry — rate limiting is a guard, not
 * a correctness invariant, and the failure mode of being briefly
 * un-limited is milder than the failure mode of being down.
 */

import type { Request, Response, NextFunction } from 'express'
import { ErrorCodes } from '../../shared/api-contracts.js'
import type { RateLimitError } from '../../shared/api-contracts.js'
import { config } from '../config.js'
import { getRateLimitStore } from '../services/rateLimitStore.js'
import { clientIp } from '../http/clientIp.js'

export type RateLimitedRoute = keyof typeof config.rateLimit.routes

/**
 * Build the limiter for one route. The route string is both the config
 * lookup and the bucket-key suffix.
 */
export function rateLimit(route: RateLimitedRoute) {
  const { max, windowMs } = config.rateLimit.routes[route]

  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    const key = `ip:${clientIp(req)}:${route}`

    let verdict
    try {
      verdict = await getRateLimitStore().hit({ key, limit: max, windowMs })
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(
        `[rateLimit] store failed for ${key}, allowing request: ${(err as Error).message}`
      )
      return next()
    }

    if (verdict.allowed) return next()

    // Whole seconds, and never 0 — a Retry-After of 0 invites an
    // immediate retry that is certain to be rejected again.
    const retryAfter = Math.max(1, Math.ceil(verdict.retryAfterMs / 1000))
    const body: RateLimitError = {
      error: ErrorCodes.RATE_LIMIT_EXCEEDED,
      message: `Too many requests. Try again in ${retryAfter} second${retryAfter === 1 ? '' : 's'}.`,
      retryAfter,
    }

    res.setHeader('Retry-After', String(retryAfter))
    res.status(429).json(body)
  }
}
