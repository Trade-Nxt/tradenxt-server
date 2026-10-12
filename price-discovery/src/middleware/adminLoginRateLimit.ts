/**
 * Per-IP rate limit on POST /admin/login.
 *
 * The admin panel has one known surface with a guessable username, so
 * unlimited bcrypt attempts is the obvious way in. Five per fifteen
 * minutes per IP makes online guessing useless while leaving a real
 * admin who fat-fingers their password twice unbothered.
 *
 * DELIBERATELY NOT an account lockout. A lockout turns a guessing attack
 * into a denial-of-service one: anyone who knows the username can lock
 * the account out of its own panel. The rate limit costs the attacker
 * everything and costs a legitimate admin a short wait.
 *
 * Reuses the task-4 RateLimitStore — the same sliding window, the same
 * "only served requests are counted" rule, so Retry-After stays a promise
 * rather than a moving target. No second limiter interface.
 *
 * BUCKET NAMESPACE: keys are `admin-login:<ip>`. The buyer limiter uses
 * `ip:<addr>:<route>`, so the two cannot collide and an admin hammering
 * the login form can never consume a buyer's /rfq/start budget (or the
 * reverse).
 *
 * Policy constants live here rather than in config.ts, which is a
 * protected file under this task's spec. Env overrides are read directly
 * so the values remain tunable without a deploy.
 */

import type { Request, Response, NextFunction } from 'express'
import { ErrorCodes } from '../../shared/api-contracts.js'
import type { RateLimitError } from '../../shared/api-contracts.js'
import { clientIp } from '../http/clientIp.js'
import { getRateLimitStore } from '../services/rateLimitStore.js'

const int = (key: string, fallback: number): number => {
  const raw = process.env[key]
  if (!raw) return fallback
  const n = Number.parseInt(raw, 10)
  return Number.isNaN(n) ? fallback : n
}

export const ADMIN_LOGIN_BUCKET_PREFIX = 'admin-login:'

export const adminLoginPolicy = {
  max: int('RATE_LIMIT_ADMIN_LOGIN_MAX', 5),
  windowMs: int('RATE_LIMIT_ADMIN_LOGIN_WINDOW_MS', 15 * 60 * 1000),
}

export async function adminLoginRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const key = `${ADMIN_LOGIN_BUCKET_PREFIX}${clientIp(req)}`

  let verdict
  try {
    verdict = await getRateLimitStore().hit({
      key,
      limit: adminLoginPolicy.max,
      windowMs: adminLoginPolicy.windowMs,
    })
  } catch (err) {
    // Fail open, as established in task 4: a store outage must not lock
    // admins out of their own panel. Guessing still has to beat bcrypt.
    // eslint-disable-next-line no-console
    console.warn(
      `[adminLoginRateLimit] store failed for ${key}, allowing request: ${(err as Error).message}`
    )
    next()
    return
  }

  if (verdict.allowed) {
    next()
    return
  }

  const retryAfter = Math.max(1, Math.ceil(verdict.retryAfterMs / 1000))
  // Same body shape as the buyer limiter — one 429 contract, not two.
  const body: RateLimitError = {
    error: ErrorCodes.RATE_LIMIT_EXCEEDED,
    message: `Too many login attempts. Try again in ${retryAfter} second${retryAfter === 1 ? '' : 's'}.`,
    retryAfter,
  }

  res.setHeader('Retry-After', String(retryAfter))
  res.status(429).json(body)
}
