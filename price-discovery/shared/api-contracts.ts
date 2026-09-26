/**
 * Price Discovery Portal — shared API contracts.
 *
 * Imported by BOTH the frontend (eshop) and the backend (price-discovery
 * module inside tradenxt). Keep this file the single source of truth for
 * request/response shapes so the two sides can't drift.
 *
 * Guiding principle: no price ever appears in any response body.
 * Prices only leave the server via the emailed proposal PDF.
 */

// ─────────────────────────────────────────────────────────────
// Domain primitives (mirror src/types.ts on the frontend)
// ─────────────────────────────────────────────────────────────

export type StockStatus = 'in_stock' | 'made_to_order' | 'low_stock'

export interface Spec {
  label: string
  value: string
}

export interface Product {
  itemCode: string
  name: string
  brand: string
  category: string
  shortDescription: string
  uom: string
  moq: number
  step: number
  leadTimeDays: number
  stock: StockStatus
  specs: Spec[]
  accent: string
}

export interface CartLine {
  itemCode: string
  qty: number
}

// ─────────────────────────────────────────────────────────────
// GET /api/catalogue
// Public, cached, no auth. Replaces the static import.
// ─────────────────────────────────────────────────────────────

export interface CatalogueResponse {
  products: Product[]
  categories: string[]
  /** ISO timestamp of the nightly rebuild; used for cache validation */
  version: string
}

// ─────────────────────────────────────────────────────────────
// Delivery location
// ─────────────────────────────────────────────────────────────

/**
 * Canonical list of Indian states + union territories.
 * Source of truth for BOTH:
 *   - frontend dropdown options in the delivery location input
 *   - backend runtime validation of RfqStartRequest.deliveryState
 * If this list ever needs to change, this is the ONE place to edit.
 */
export const INDIAN_STATES_AND_UTS = [
  // 28 states
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  // 8 union territories
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const

export type IndianState = (typeof INDIAN_STATES_AND_UTS)[number]

// ─────────────────────────────────────────────────────────────
// POST /api/rfq/start
// Buyer submits the RFQ form. Server generates + emails OTP.
// ─────────────────────────────────────────────────────────────

export interface RfqContact {
  companyName: string
  email: string   // work email
  mobile: string  // E.164 recommended
  industry: string
}

export interface RfqStartRequest {
  lines: CartLine[]
  contact: RfqContact
  /** Indian state or UT — captured from the delivery location input before RFQ. */
  deliveryState: IndianState
  /** 6-digit Indian pincode. */
  deliveryPincode: string
  captchaToken: string     // Turnstile token
  /**
   * Gap #6. Literal `true`, not `boolean` — a request without consent is
   * not a valid RfqStartRequest, so the type says so rather than leaving
   * it to a runtime check. The server still validates: a JS client can
   * send anything.
   */
  consent: true
  idempotencyKey: string   // client-generated UUID — gap #2
}

export interface RfqStartResponse {
  rfqId: string           // opaque handle for /verify
  otpExpiresIn: number    // seconds
  emailMasked: string     // "proc***@acme.com"
}

// ─────────────────────────────────────────────────────────────
// POST /api/rfq/verify
// Buyer submits the 6-digit code. Server runs the quote engine.
// ─────────────────────────────────────────────────────────────

export interface RfqVerifyRequest {
  rfqId: string
  code: string  // 6 digits
  /**
   * Optional for now — gap #2. Send one and a retried verify replays
   * the original answer instead of re-running the quote engine.
   * Omit it and the request is simply not deduplicated.
   */
  idempotencyKey?: string
}

export type RfqVerifyResponse =
  | {
      status: 'sent'
      quoteRef: string
      message: string
    }
  | {
      status: 'held'
      quoteRef: string
      message: string
      reviewEtaHours: number
    }

// ─────────────────────────────────────────────────────────────
// Error envelope — every 4xx/5xx uses this shape
// ─────────────────────────────────────────────────────────────

export interface ApiError {
  /** Machine-readable code, e.g. RATE_LIMITED, INVALID_CODE, OTP_EXPIRED */
  error: string
  /** Human-readable message safe to show the user */
  message: string
  /** Optional structured detail (validation errors etc.) */
  details?: unknown
}

/**
 * Body of a 429 from the per-IP rate limiter. `retryAfter` is whole
 * seconds until the window lets the caller through, and matches the
 * Retry-After response header on the same reply.
 */
export interface RateLimitError {
  error: typeof ErrorCodes.RATE_LIMIT_EXCEEDED
  message: string
  retryAfter: number
}

/** Known error codes — keep in sync between frontend + backend */
export const ErrorCodes = {
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
  /** Address is malformed — not a judgement about the domain. */
  INVALID_EMAIL: 'INVALID_EMAIL',
  /** Address is well-formed but a consumer or throwaway mailbox. */
  WORK_EMAIL_REQUIRED: 'WORK_EMAIL_REQUIRED',
  CAPTCHA_FAILED: 'CAPTCHA_FAILED',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  INVALID_ITEM: 'INVALID_ITEM',
  MOQ_VIOLATION: 'MOQ_VIOLATION',
  RATE_LIMITED: 'RATE_LIMITED',
  /** Per-IP sliding-window limit hit. Carries retryAfter + a Retry-After header. */
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  /** @deprecated superseded by the two specific codes below; kept so
   *  any client already matching on it does not break. */
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  /** Key reused with a different request body. */
  IDEMPOTENCY_KEY_CONFLICT: 'IDEMPOTENCY_KEY_CONFLICT',
  /** Same key and body, but the first request is still running. */
  IDEMPOTENCY_REQUEST_IN_PROGRESS: 'IDEMPOTENCY_REQUEST_IN_PROGRESS',
  INVALID_CODE: 'INVALID_CODE',
  OTP_EXPIRED: 'OTP_EXPIRED',
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',
  INTERNAL: 'INTERNAL',
} as const

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes]
