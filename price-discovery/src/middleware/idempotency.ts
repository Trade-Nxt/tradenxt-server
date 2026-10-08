/**
 * Idempotency middleware — gap #2.
 *
 * The client sends `idempotencyKey` in the body (a UUID generated once
 * per form submission). If the same key arrives again we return the
 * ORIGINAL response instead of doing the work twice. That is what stops
 * a double-click sending two OTPs, or a mobile retry issuing a second
 * quote off one enquiry.
 *
 * Four outcomes, and the caller sees no change in the happy path:
 *   - new key                      → run the handler, cache a 2xx result
 *   - same key, same body, cached  → replay the cached status + body
 *   - same key, same body, running → 409 IDEMPOTENCY_REQUEST_IN_PROGRESS
 *   - same key, different body     → 409 IDEMPOTENCY_KEY_CONFLICT
 *
 * "Same body" means the SHA-256 of the canonicalized body matches, so
 * key reuse across genuinely different payloads is caught rather than
 * silently replaying the wrong answer.
 *
 * Non-2xx responses are never cached: a validation error or a wrong OTP
 * must be retryable with the same key, otherwise the buyer is stuck with
 * a cached failure until the record expires.
 *
 * Storage is behind `IdempotencyStore` — in-memory for the scaffold,
 * Mongo in Package A. See idempotencyStore.ts.
 */

import { createHash } from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
import { ErrorCodes } from '../../shared/api-contracts.js'
import { expiryFrom, getIdempotencyStore } from '../services/idempotencyStore.js'
import type { IdempotentResponse } from '../services/idempotencyStore.js'

/**
 * Stable hash of a request body. Object keys are sorted recursively so
 * that two JSON encodings of the same payload agree — clients are not
 * required to preserve key order between retries.
 *
 * `idempotencyKey` itself is excluded: it identifies the attempt, it is
 * not part of what was asked for, and including it would make every
 * record trivially self-consistent.
 */
export function hashRequestBody(body: unknown): string {
  return createHash('sha256').update(canonicalize(body, 'idempotencyKey')).digest('hex')
}

function canonicalize(value: unknown, omitKey?: string): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalize(v)).join(',')}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([k]) => k !== omitKey)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`)
  return `{${entries.join(',')}}`
}

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: code, message })
}

async function guard(
  req: Request,
  res: Response,
  next: NextFunction,
  keyRequired: boolean
) {
  const key = req.body?.idempotencyKey as string | undefined

  if (!key) {
    if (keyRequired) {
      return sendError(
        res,
        400,
        ErrorCodes.INVALID_PAYLOAD,
        'idempotencyKey is required'
      )
    }
    // Route where the contract does not carry a key yet — pass through
    // rather than breaking clients that predate it.
    return next()
  }

  const store = getIdempotencyStore()
  const now = new Date()
  const requestHash = hashRequestBody(req.body)

  const { created, record } = await store.reserve({
    key,
    method: req.method,
    path: req.path,
    requestHash,
    response: null,
    createdAt: now,
    expiresAt: expiryFrom(now),
  })

  if (!created) {
    if (record.requestHash !== requestHash) {
      return sendError(
        res,
        409,
        ErrorCodes.IDEMPOTENCY_KEY_CONFLICT,
        'This idempotency key was already used with a different request body'
      )
    }
    if (!record.response) {
      return sendError(
        res,
        409,
        ErrorCodes.IDEMPOTENCY_REQUEST_IN_PROGRESS,
        'A request with this idempotency key is still being processed'
      )
    }

    const cached = record.response
    if (cached.headers) {
      for (const [name, value] of Object.entries(cached.headers)) {
        res.setHeader(name, value)
      }
    }
    return res.status(cached.status).json(cached.body)
  }

  // We own the reservation. Capture the body as it is written, and settle
  // the record once the response is actually finished — which also covers
  // the handler throwing into errorHandler, or writing nothing at all.
  let captured: unknown
  let didCapture = false

  const originalJson = res.json.bind(res)
  res.json = (body: unknown) => {
    captured = body
    didCapture = true
    return originalJson(body)
  }

  res.on('finish', () => {
    const ok = didCapture && res.statusCode >= 200 && res.statusCode < 300
    const settle = ok
      ? store.complete(key, buildCachedResponse(res, captured))
      : // Non-2xx, or nothing sent: drop the reservation so the same key
        // can be retried. Leaving it would strand the buyer on a 409.
        store.release(key)

    void Promise.resolve(settle).catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(`[idempotency] could not settle key ${key}: ${err.message}`)
    })
  })

  next()
}

function buildCachedResponse(res: Response, body: unknown): IdempotentResponse {
  const contentType = res.getHeader('content-type')
  return {
    status: res.statusCode,
    body,
    headers: typeof contentType === 'string' ? { 'content-type': contentType } : undefined,
  }
}

/**
 * Idempotency for routes whose contract mandates `idempotencyKey`
 * (POST /rfq/start). A missing key is a 400.
 *
 * Signature is unchanged from the original scaffold — an Express
 * RequestHandler, mounted per-route in routes.ts.
 */
export function idempotencyGuard(req: Request, res: Response, next: NextFunction) {
  void guard(req, res, next, true).catch(next)
}

/**
 * Same behaviour, but a missing key passes through instead of 400ing.
 *
 * For POST /rfq/verify: `RfqVerifyRequest.idempotencyKey` is optional
 * because the frontend does not send one yet. Once it does, this can
 * become `idempotencyGuard`.
 */
export function optionalIdempotencyGuard(
  req: Request,
  res: Response,
  next: NextFunction
) {
  void guard(req, res, next, false).catch(next)
}
