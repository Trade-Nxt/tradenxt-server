import type { Request, Response, NextFunction } from 'express'
import type {
  RfqStartRequest,
  RfqStartResponse,
  RfqVerifyRequest,
  RfqVerifyResponse,
} from '../../shared/api-contracts.js'
import { ErrorCodes, INDIAN_STATES_AND_UTS } from '../../shared/api-contracts.js'
import { verifyCaptcha } from '../services/captcha.js'
import { checkStartRateLimit, checkVerifyRateLimit } from '../services/rateLimit.js'
import { prepareOtp, verifyOtp } from '../services/otpService.js'
import { sendOtpMail } from '../services/mailer.js'
import { runQuoteOrchestrator, deliverQuote } from '../services/quoteOrchestrator.js'
import { recordLeadOnStart, appendLeadQuoteRef, hashIp } from '../services/leadService.js'
import { buildConsentAudit } from '../services/consentAudit.js'
import { classify, WORK_EMAIL_REQUIRED_MESSAGE } from '../services/workEmailValidator.js'
import { clientIp } from '../http/clientIp.js'

/**
 * POST /api/rfq/start
 * Validates the payload, generates an OTP, emails it via Zoho ZeptoMail,
 * and returns an opaque rfqId the client uses for /verify.
 */
export async function startRfq(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as RfqStartRequest

    // Basic shape validation (a real project should use zod / valibot).
    if (!body || !Array.isArray(body.lines) || body.lines.length === 0) {
      return sendError(res, 400, ErrorCodes.INVALID_PAYLOAD, 'lines is required')
    }
    if (!body.contact?.email || !body.contact?.companyName) {
      return sendError(res, 400, ErrorCodes.INVALID_PAYLOAD, 'contact is incomplete')
    }

    // Gap #7 — work-email check runs before ANY side effect: before the
    // rate-limit spend, before the captcha call, before the consent audit
    // row and before the OTP. An address we will not serve should not
    // cause a write or a send anywhere, least of all an email to it.
    //
    // Pure string work, so it sits ahead of the consent gate without
    // spending anything the consent gate protects.
    const emailClass = classify(body.contact.email)
    if (emailClass === 'invalid') {
      return sendError(res, 400, ErrorCodes.INVALID_EMAIL, 'That email address is not valid')
    }
    if (emailClass === 'consumer' || emailClass === 'disposable') {
      return sendError(res, 400, ErrorCodes.WORK_EMAIL_REQUIRED, WORK_EMAIL_REQUIRED_MESSAGE)
    }
    if (!/^\d{6}$/.test(body.deliveryPincode)) {
      return sendError(res, 400, ErrorCodes.INVALID_PAYLOAD, 'deliveryPincode must be 6 digits')
    }
    if (
      !body.deliveryState ||
      !(INDIAN_STATES_AND_UTS as readonly string[]).includes(body.deliveryState)
    ) {
      return sendError(res, 400, ErrorCodes.INVALID_PAYLOAD, 'deliveryState must be a valid Indian state or UT')
    }
    // Gap #6 — consent is a correctness gate, checked before ANY
    // downstream work: no rate-limit spend, no captcha call, no lead row,
    // no OTP. A request without consent is not one we may act on at all.
    if (body.consent !== true) {
      return sendError(res, 400, ErrorCodes.CONSENT_REQUIRED, 'consent is required')
    }
    const consent = buildConsentAudit(req)

    // Gap #1 — the per-IP limit already ran in middleware; this is the
    // per-email dimension, which an IP limit cannot express.
    const ip = clientIp(req)
    const limited = await checkStartRateLimit({ email: body.contact.email })
    if (limited) {
      return sendError(res, 429, ErrorCodes.RATE_LIMITED, 'Too many requests. Try again later.')
    }

    // Captcha (Gap #1 supporting) — Turnstile server-side verify.
    const captchaOk = await verifyCaptcha(body.captchaToken, ip)
    if (!captchaOk) {
      return sendError(res, 400, ErrorCodes.CAPTCHA_FAILED, 'Captcha verification failed')
    }

    // Gap #6 — persist the consent/lead audit row after captcha passes,
    // before the OTP is created. quoteRefs is appended later on verify.
    await recordLeadOnStart({
      email: body.contact.email,
      companyName: body.contact.companyName,
      mobile: body.contact.mobile,
      industry: body.contact.industry,
      ipHash: hashIp(ip),
      consent,
    })

    // Mint the OTP, send it, and only then persist it.
    //
    // Order matters. Persisting first left an orphan rfqOtp row whenever
    // the mail failed: the buyer got a 500, no code ever arrived, and a
    // dead row sat in the collection until its TTL swept it. Sending
    // first means a failed send leaves nothing behind — the buyer simply
    // retries. OTP mail is deliberately not queued (a code retried five
    // minutes later has already expired), so a send failure must fail the
    // request, and that is exactly what this ordering gives.
    const otp = await prepareOtp({
      email: body.contact.email,
      payload: body,
    })

    await sendOtpMail({
      to: body.contact.email,
      code: otp.code,
      companyName: body.contact.companyName,
      expiresInSeconds: otp.expiresIn,
    })

    await otp.commit()

    const response: RfqStartResponse = {
      rfqId: otp.rfqId,
      otpExpiresIn: otp.expiresIn,
      emailMasked: maskEmail(body.contact.email),
    }
    res.status(200).json(response)
  } catch (err) {
    next(err)
  }
}

/**
 * POST /api/rfq/verify
 * Verifies the OTP. On pass, runs the quote engine and returns sent/held.
 * Prices never appear in the response body — the actual numbers only
 * leave the server via the emailed PDF attachment.
 */
export async function verifyRfq(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as RfqVerifyRequest
    if (!body?.rfqId || !body?.code) {
      return sendError(res, 400, ErrorCodes.INVALID_PAYLOAD, 'rfqId and code are required')
    }

    // Brute-force guard on this rfqId.
    const attemptsExceeded = await checkVerifyRateLimit(body.rfqId)
    if (attemptsExceeded) {
      return sendError(res, 429, ErrorCodes.TOO_MANY_ATTEMPTS, 'Too many attempts')
    }

    const result = await verifyOtp(body.rfqId, body.code)
    if (result.status === 'expired') {
      return sendError(res, 410, ErrorCodes.OTP_EXPIRED, 'This code has expired')
    }
    if (result.status === 'invalid') {
      return sendError(res, 401, ErrorCodes.INVALID_CODE, 'Incorrect code')
    }

    // OTP passed — run the quote orchestrator (calls tradenxt-server).
    const engineResult = await runQuoteOrchestrator(result.payload)

    // Gap #6 — link the generated quote back to the lead audit row.
    await appendLeadQuoteRef(result.payload.contact.email, engineResult.quoteRef)

    if (engineResult.decision === 'hold') {
      // Held quotes wait for admin review before deliverQuote fires.
      const response: RfqVerifyResponse = {
        status: 'held',
        quoteRef: engineResult.quoteRef,
        message: `Under review — we'll email your quotation within ${engineResult.reviewEtaHours} hours.`,
        reviewEtaHours: engineResult.reviewEtaHours,
      }
      return res.status(200).json(response)
    }

    // Auto-release: render the PDF and email it right now. This is the
    // only path that lets pricing information leave the server, and it
    // leaves as a PDF attachment — never in the response body.
    //
    // Gap #3: a provider outage no longer 500s a request whose OTP is
    // already spent — deliverQuote parks the mail on the retry queue and
    // reports `delivered: false`. Status stays `sent` either way (the
    // quote is issued); only the wording changes, so the contract and the
    // frontend are untouched.
    const delivery = await deliverQuote(engineResult.quote)
    const masked = maskEmail(result.payload.contact.email)

    const response: RfqVerifyResponse = {
      status: 'sent',
      quoteRef: engineResult.quoteRef,
      message: delivery.delivered
        ? `Quotation emailed to ${masked}`
        : `Quotation issued — it's on its way to ${masked}. If it hasn't arrived shortly, our team will follow up.`,
    }
    res.status(200).json(response)
  } catch (err) {
    next(err)
  }
}

// ─── helpers ─────────────────────────────────────────────────

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!domain) return email
  const shown = local.slice(0, Math.min(4, local.length))
  return `${shown}${'*'.repeat(Math.max(3, local.length - shown.length))}@${domain}`
}

function sendError(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: code, message })
}
