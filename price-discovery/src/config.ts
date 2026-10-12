/**
 * Typed, validated env config. Fail fast on startup if anything critical
 * is missing — better than a mysterious undefined at request time.
 */

const required = (key: string): string => {
  const v = process.env[key]
  if (!v) throw new Error(`Missing required env var: ${key}`)
  return v
}

const optional = (key: string, fallback: string): string =>
  process.env[key] ?? fallback

const int = (key: string, fallback: number): number => {
  const raw = process.env[key]
  if (!raw) return fallback
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n)) throw new Error(`Env var ${key} is not an integer: ${raw}`)
  return n
}

const bool = (key: string, fallback: boolean): boolean => {
  const raw = process.env[key]
  if (!raw) return fallback
  return raw === '1' || raw.toLowerCase() === 'true'
}

// ─── Mail transport selection ────────────────────────────────

export type MailTransport = 'stub' | 'stub-fail' | 'nodemailer' | 'zeptomail'

const TRANSPORTS: readonly MailTransport[] = [
  'stub',
  // Dev/test only: every send throws, to exercise the retry queue (gap #3).
  'stub-fail',
  'nodemailer',
  'zeptomail',
]

const smtp = {
  host: process.env.SMTP_HOST ?? '',
  port: int('SMTP_PORT', 587),
  user: process.env.SMTP_USER ?? '',
  pass: process.env.SMTP_PASS ?? '',
  /** Implicit TLS. Defaults on for 465 (SMTPS), off for 587 (STARTTLS). */
  secure: bool('SMTP_SECURE', int('SMTP_PORT', 587) === 465),
}

const hasSmtpCreds = !!(smtp.host && smtp.user && smtp.pass)
const hasZeptoToken = !!process.env.ZEPTOMAIL_TOKEN

/**
 * Explicit MAIL_TRANSPORT wins. With nothing set we infer from whichever
 * credentials are present, so existing ZeptoMail deployments keep working
 * untouched and a bare checkout still boots in stub mode.
 *
 * A transport asked for without its credentials degrades to stub rather
 * than throwing — dev machines shouldn't need creds to start the server.
 */
const resolveMailTransport = (): MailTransport => {
  const raw = (process.env.MAIL_TRANSPORT ?? '').trim().toLowerCase()

  if (raw && !TRANSPORTS.includes(raw as MailTransport)) {
    throw new Error(
      `Env var MAIL_TRANSPORT is not a known transport: ${raw} (expected ${TRANSPORTS.join(' | ')})`
    )
  }

  const requested = (raw || null) as MailTransport | null

  if (requested === 'nodemailer' && !hasSmtpCreds) {
    // eslint-disable-next-line no-console
    console.warn(
      '[config] MAIL_TRANSPORT=nodemailer but SMTP_HOST/SMTP_USER/SMTP_PASS are incomplete — falling back to stub.'
    )
    return 'stub'
  }
  if (requested === 'zeptomail' && !hasZeptoToken) {
    // eslint-disable-next-line no-console
    console.warn(
      '[config] MAIL_TRANSPORT=zeptomail but ZEPTOMAIL_TOKEN is empty — falling back to stub.'
    )
    return 'stub'
  }
  if (requested) return requested

  if (hasSmtpCreds) return 'nodemailer'
  if (hasZeptoToken) return 'zeptomail'
  return 'stub'
}

export const config = {
  nodeEnv: optional('NODE_ENV', 'development'),
  port: int('PORT', 3001),

  tradenxt: {
    // SERVER_BASE_URL already includes /api/v1, just append /price-discovery
    // TRADENXT_SERVER_URL is the full path for backwards compatibility
    baseUrl: process.env.TRADENXT_SERVER_URL 
      ?? (process.env.SERVER_BASE_URL ? `${process.env.SERVER_BASE_URL}/price-discovery` : 'http://localhost:3000/api/v1/price-discovery'),
    // Shared secret with tradenxt-server — JWT is generated at runtime
    serviceSecret: process.env.JWT_SECRET ?? '',
  },

  mongo: {
    // Use MONGODB_URI (production) with MONGO_URI as fallback (legacy)
    uri: optional('MONGODB_URI', optional('MONGO_URI', 'mongodb://localhost:27017')),
    db: optional('MONGO_DB', 'tradenxt'),
  },

  /**
   * Proxies allowed to set X-Forwarded-For, as IPs or CIDR ranges.
   *
   * Empty (the default) means trust nothing: X-Forwarded-For is ignored
   * entirely and the socket address is used. That is the safe default —
   * a directly-exposed service that believed the header would let anyone
   * rotate it and walk past every per-IP rate limit.
   *
   * The literal 'trust-all' is a local-testing escape hatch and warns at
   * boot. Never set it anywhere reachable from the internet.
   */
  trustProxy: (process.env.TRUST_PROXY_LIST ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0),

  mail: {
    transport: resolveMailTransport(),
    /** Envelope sender for every transport. ZEPTOMAIL_FROM_* stay as fallbacks. */
    fromAddress: optional(
      'MAIL_FROM',
      optional('ZEPTOMAIL_FROM_ADDRESS', 'noreply@tradenxt.com')
    ),
    fromName: optional('MAIL_FROM_NAME', optional('ZEPTOMAIL_FROM_NAME', 'TradeNXT')),
    smtp,
  },

  idempotency: {
    /** Retention for a stored key + response. Gap #2. */
    ttlMs: int('IDEMPOTENCY_TTL_MS', 24 * 60 * 60 * 1000),
  },

  mailQueue: {
    /** How often the background worker looks for due jobs. */
    tickMs: int('MAIL_QUEUE_TICK_MS', 60 * 1000),
    /** Worker attempts before a job is dead-lettered. */
    maxAttempts: int('MAIL_QUEUE_MAX_ATTEMPTS', 5),
    /** A job left in `sending` longer than this is assumed crashed. */
    staleLockMs: int('MAIL_QUEUE_STALE_LOCK_MS', 2 * 60 * 1000),
    /** Jobs claimed per tick — a ceiling on burst SMTP traffic. */
    batchSize: int('MAIL_QUEUE_BATCH_SIZE', 10),
  },

  zeptomail: {
    apiUrl: optional('ZEPTOMAIL_API_URL', 'https://api.zeptomail.in/v1.1/email'),
    token: process.env.ZEPTOMAIL_TOKEN, // optional — mailer runs in stub mode without it
    fromAddress: optional('ZEPTOMAIL_FROM_ADDRESS', 'noreply@tradenxt.com'),
    fromName: optional('ZEPTOMAIL_FROM_NAME', 'TradeNXT'),
  },

  turnstile: {
    secret: process.env.TURNSTILE_SECRET, // optional — captcha runs in stub mode without it
  },

  rateLimit: {
    startPerEmail: int('RFQ_START_RATE_PER_EMAIL', 3),
    verifyAttempts: int('RFQ_VERIFY_ATTEMPTS', 5),

    /**
     * Per-IP sliding windows, one entry per rate-limited route (task 4).
     * The key here is also the bucket-key suffix, so it must match the
     * mounted path.
     */
    routes: {
      '/rfq/start': {
        max: int('RATE_LIMIT_RFQ_START_MAX', 5),
        windowMs: int('RATE_LIMIT_RFQ_START_WINDOW_MS', 15 * 60 * 1000),
      },
      '/rfq/verify': {
        max: int('RATE_LIMIT_RFQ_VERIFY_MAX', 10),
        windowMs: int('RATE_LIMIT_RFQ_VERIFY_WINDOW_MS', 15 * 60 * 1000),
      },
      '/catalogue': {
        max: int('RATE_LIMIT_CATALOGUE_MAX', 60),
        windowMs: int('RATE_LIMIT_CATALOGUE_WINDOW_MS', 60 * 1000),
      },
    },
  },

  otp: {
    expiresInSeconds: int('OTP_EXPIRES_IN_SECONDS', 600),
    length: int('OTP_LENGTH', 6),
  },

  // Admin review panel (Package B). Separate JWT, single account (MVP).
  admin: {
    email: process.env.ADMIN_EMAIL ?? '',
    passwordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
    jwtSecret: process.env.ADMIN_JWT_SECRET ?? '',
    sessionTtlSeconds: int('ADMIN_SESSION_TTL_SECONDS', 8 * 60 * 60),
  },
} as const

/** True when we should hit a real mail provider / Turnstile. Otherwise use stubs. */
export const isRealMode = {
  mail: config.mail.transport === 'nodemailer' || config.mail.transport === 'zeptomail',
  captcha: !!config.turnstile.secret,
}

// required helper is exported for tests / future use
export { required }
