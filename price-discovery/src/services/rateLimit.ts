/**
 * Rate limiting — gap #1, non-IP dimensions.
 *
 * Per-IP limits live in middleware/rateLimit.ts, applied per route. What
 * stays here are the two dimensions an IP limit cannot express:
 *
 *   - per EMAIL on /rfq/start, so one address cannot be signed up for
 *     OTPs repeatedly from a rotating pool of addresses
 *   - per RFQ ID on /rfq/verify, the brute-force guard on OTP attempts —
 *     a different concern from request rate, and the reason /rfq/verify
 *     has both this and an IP limit
 *
 * The in-memory Map that used to back these is gone; both now go through
 * the shared RateLimitStore, so there is one storage mechanism and one
 * sliding-window implementation for every dimension.
 */

import { config } from '../config.js'
import { getRateLimitStore } from './rateLimitStore.js'

const HOUR_MS = 60 * 60 * 1000

/**
 * A store failure must not 500 a legitimate buyer. Rate limiting is a
 * guard, not a correctness invariant, so it fails OPEN with a warning —
 * the same policy the per-IP middleware applies.
 */
async function overLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  try {
    const verdict = await getRateLimitStore().hit({ key, limit, windowMs })
    return !verdict.allowed
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `[rateLimit] store failed for ${key}, allowing request: ${(err as Error).message}`
    )
    return false
  }
}

/**
 * True when this email has already asked for too many OTPs this hour.
 *
 * The IP dimension moved to the per-route middleware, which is both
 * stricter (5 per 15 min) and applied before the controller runs.
 */
export async function checkStartRateLimit(input: { email: string }): Promise<boolean> {
  return overLimit(
    `email:${input.email.toLowerCase()}:/rfq/start`,
    config.rateLimit.startPerEmail,
    HOUR_MS
  )
}

/** True when this rfqId has burned through its OTP attempts. */
export async function checkVerifyRateLimit(rfqId: string): Promise<boolean> {
  return overLimit(`rfq:${rfqId}:attempts`, config.rateLimit.verifyAttempts, HOUR_MS)
}
