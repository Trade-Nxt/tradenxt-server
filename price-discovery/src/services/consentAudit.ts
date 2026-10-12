/**
 * Consent audit trail — gap #6.
 *
 * Buyers tick a consent box before submitting an RFQ. What makes that
 * defensible later is not the boolean but the surrounding evidence: when
 * it was given, from where, by which client, and against which version of
 * the wording they agreed to.
 *
 * Building the record is kept pure and separate from persisting it so the
 * derivation can be tested without a database, and so the controller has
 * exactly one place to get a consent record from.
 *
 * `consentedAt` is server time, never taken from the client — a timestamp
 * the submitter controls is not evidence of anything.
 */

import type { Request } from 'express'
import { clientIp } from '../http/clientIp.js'

/**
 * Version of the consent wording the buyer agreed to.
 *
 * Bump this whenever the consent copy on the frontend changes, so old
 * records stay attributable to the text that was actually shown. Declared
 * here once; never inline the literal at a call site.
 */
export const CONSENT_VERSION = 'v1-2026-01'

export interface ConsentAudit {
  /** Always true — a request without consent never reaches this point. */
  consentGiven: true
  consentedAt: Date
  /** Empty string when the caller cannot be identified. */
  consentIp: string
  /** Empty string when the client sent no User-Agent. */
  consentUserAgent: string
  consentVersion: string
}

/**
 * Derive the audit record for a consenting request.
 *
 * `now` is injectable for tests; production always uses server time.
 */
export function buildConsentAudit(req: Request, now: Date = new Date()): ConsentAudit {
  const ua = req.headers['user-agent']
  return {
    consentGiven: true,
    consentedAt: now,
    consentIp: clientIp(req),
    consentUserAgent: typeof ua === 'string' ? ua : '',
    consentVersion: CONSENT_VERSION,
  }
}
