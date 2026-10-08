/**
 * Outbound mail, with a pluggable transport.
 *
 * `MAIL_TRANSPORT` picks one of:
 *   - `stub`       — logs to console, writes attachments to the OS temp dir
 *   - `nodemailer` — SMTP (Gmail for dev/staging, any SMTP host really)
 *   - `zeptomail`  — Zoho ZeptoMail HTTP API
 *
 * With nothing set, the transport is inferred from whichever credentials
 * are present (see config.ts), so a bare checkout runs in stub mode and
 * lets the frontend team develop against the API with no creds at all.
 *
 * Callers never see the transport: `sendOtpMail` / `sendQuotationMail`
 * build a neutral `OutboundMail` and hand it to `deliver`. Adding a
 * provider means one more branch there, nothing else.
 *
 * Sends here still throw on failure. Retrying is `mailQueue.ts`'s job
 * (gap #3): `deliverQuote` catches, parks the message, and a worker
 * replays it through `sendOutboundMail`.
 */

import { Buffer } from 'node:buffer'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { config } from '../config.js'

interface SendOtpMailInput {
  to: string
  code: string
  companyName: string
  expiresInSeconds: number
}

export async function sendOtpMail(input: SendOtpMailInput): Promise<void> {
  const minutes = Math.round(input.expiresInSeconds / 60)

  await deliver({
    to: input.to,
    toName: input.companyName,
    subject: `Your TradeNXT verification code: ${input.code}`,
    html: renderOtpHtml(input.code, minutes),
    // Keeps the OTP readable in the dev console — stub mode only.
    stubNote: `OTP ${input.code}, expires in ${input.expiresInSeconds}s`,
  })
}

// ─── Quotation delivery ──────────────────────────────────────

export interface SendQuotationMailInput {
  to: string
  companyName: string
  quoteRef: string
  pdfBytes: Uint8Array
  /** ISO date of the quote's validity end — shown in the email copy. */
  validUntil: string
}

/**
 * Delivers the finalized quotation to the buyer as an emailed PDF.
 * Called from `quoteOrchestrator.deliverQuote` only on the auto-release
 * path; held quotes wait for admin review before this fires.
 */
export async function sendQuotationMail(
  input: SendQuotationMailInput
): Promise<void> {
  await deliver(buildQuotationMail(input))
}

/**
 * The message `sendQuotationMail` would send, without sending it.
 *
 * Pure — the retry queue (gap #3) stores this so a failed delivery can be
 * replayed later without re-rendering the PDF or re-deriving the copy.
 */
export function buildQuotationMail(input: SendQuotationMailInput): OutboundMail {
  return {
    to: input.to,
    toName: input.companyName,
    subject: `Your TradeNXT quotation ${input.quoteRef}`,
    html: renderQuotationHtml(input.quoteRef, input.validUntil),
    attachment: {
      filename: `${input.quoteRef}.pdf`,
      mimeType: 'application/pdf',
      content: input.pdfBytes,
    },
    stubNote: `Quotation ${input.quoteRef}, ${input.pdfBytes.byteLength} bytes`,
  }
}

// ─── Transport dispatch ──────────────────────────────────────

export interface MailAttachment {
  filename: string
  mimeType: string
  content: Uint8Array
}

/** Provider-neutral message. Every transport renders this and nothing else. */
export interface OutboundMail {
  to: string
  toName: string
  subject: string
  html: string
  attachment?: MailAttachment
  /** Extra detail for the stub console line; ignored by real transports. */
  stubNote?: string
}

async function deliver(mail: OutboundMail): Promise<void> {
  switch (config.mail.transport) {
    case 'stub':
      return logToConsole(mail)
    case 'stub-fail':
      // Dev/test only — lets the retry queue be exercised without a
      // real provider to break. Never reachable in staging or prod.
      throw new Error(`[mailer:stub-fail] forced failure sending "${mail.subject}"`)
    case 'nodemailer':
      return sendViaSmtp(mail)
    case 'zeptomail':
      return sendViaZeptomail(mail)
  }
}

/**
 * Send an already-built message. Used by the retry queue to replay a
 * stored job; normal callers should use sendOtpMail / sendQuotationMail.
 */
export async function sendOutboundMail(mail: OutboundMail): Promise<void> {
  await deliver(mail)
}

// ─── stub ────────────────────────────────────────────────────

async function logToConsole(mail: OutboundMail): Promise<void> {
  const detail = mail.stubNote ? ` — ${mail.stubNote}` : ''
  // eslint-disable-next-line no-console
  console.log(`[mailer:stub] "${mail.subject}" → ${mail.to} (${mail.toName})${detail}`)

  if (!mail.attachment) return

  // Write the attachment out so the PDF is inspectable without a mailbox.
  const path = join(tmpdir(), mail.attachment.filename)
  try {
    await writeFile(path, mail.attachment.content)
    // eslint-disable-next-line no-console
    console.log(`[mailer:stub] attachment written to ${path}`)
  } catch (err) {
    // A stub that cannot write a temp file must not fail the request.
    // eslint-disable-next-line no-console
    console.warn(`[mailer:stub] could not write ${path}: ${(err as Error).message}`)
  }
}

// ─── nodemailer (SMTP) ───────────────────────────────────────

interface SmtpInfo {
  messageId?: string
  /** Raw final SMTP reply from the server, e.g. "250 Message received". */
  response?: string
  accepted?: string[]
  rejected?: string[]
}

type Transporter = {
  sendMail(options: Record<string, unknown>): Promise<SmtpInfo>
  use?(step: string, plugin: unknown): unknown
}

let transporter: Promise<Transporter> | null = null

/**
 * Imported lazily so stub mode runs without nodemailer installed, and so
 * one connection pool is shared across sends rather than one per email.
 */
function getTransporter(): Promise<Transporter> {
  if (!transporter) {
    const { host, port, secure, user, pass } = config.mail.smtp
    transporter = import('nodemailer')
      .then((mod) => {
        const nodemailer = (mod as { default?: unknown }).default ?? mod
        return (
          nodemailer as {
            createTransport(opts: Record<string, unknown>): Transporter
          }
        ).createTransport({
          host,
          port,
          secure,
          auth: { user, pass },
        })
      })
      .catch((err: Error) => {
        // Do not cache the failure — a later send should retry the import.
        transporter = null
        throw new Error(`Could not initialise SMTP transport: ${err.message}`)
      })
  }
  return transporter
}

/**
 * The live SMTP transporter, for diagnostics (verify scripts attach a
 * `stream` plugin to inspect the composed message). Not for sending —
 * use sendOtpMail / sendQuotationMail / sendOutboundMail.
 */
export function getMailTransporter(): Promise<Transporter> {
  return getTransporter()
}

async function sendViaSmtp(mail: OutboundMail): Promise<void> {
  const tx = await getTransporter()

  try {
    const info = await tx.sendMail({
      from: { name: config.mail.fromName, address: config.mail.fromAddress },
      to: { name: mail.toName, address: mail.to },
      subject: mail.subject,
      html: mail.html,
      attachments: mail.attachment
        ? [
            {
              filename: mail.attachment.filename,
              content: Buffer.from(mail.attachment.content),
              contentType: mail.attachment.mimeType,
            },
          ]
        : undefined,
    })

    // Support needs the provider's own handle on a message when a buyer
    // says the quotation never arrived.
    // eslint-disable-next-line no-console
    console.log(
      `[mailer:nodemailer] ${info.messageId ?? '(no id)'} → ${mail.to}: ${info.response ?? '(no response)'}`
    )
    if (info.rejected?.length) {
      throw new Error(`SMTP rejected recipients: ${info.rejected.join(', ')}`)
    }
  } catch (err) {
    throw new Error(`SMTP send failed: ${(err as Error).message}`)
  }
}

// ─── zeptomail (HTTP API) ────────────────────────────────────

async function sendViaZeptomail(mail: OutboundMail): Promise<void> {
  const body = {
    from: {
      address: config.mail.fromAddress,
      name: config.mail.fromName,
    },
    to: [{ email_address: { address: mail.to, name: mail.toName } }],
    subject: mail.subject,
    htmlbody: mail.html,
    ...(mail.attachment
      ? {
          attachments: [
            {
              content: Buffer.from(mail.attachment.content).toString('base64'),
              mime_type: mail.attachment.mimeType,
              name: mail.attachment.filename,
            },
          ],
        }
      : {}),
  }

  const res = await fetch(config.zeptomail.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Zoho-enczapikey ${config.zeptomail.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`ZeptoMail send failed: ${res.status} ${text}`)
  }
}

// ─── Templates ───────────────────────────────────────────────

// TODO: replace with a real templated email that matches TradeNXT branding.
function renderOtpHtml(code: string, minutes: number): string {
  return `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>Your verification code</h2>
      <p>Enter this code to view your quotation:</p>
      <p style="font-size: 32px; letter-spacing: 4px; font-weight: 600; margin: 24px 0;">${code}</p>
      <p style="color: #666; font-size: 14px;">This code expires in ${minutes} minutes.</p>
      <p style="color: #999; font-size: 12px;">If you didn't request this, you can ignore this email.</p>
    </div>
  `.trim()
}

function renderQuotationHtml(quoteRef: string, validUntil: string): string {
  const validDate = formatDate(validUntil)
  return `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="margin: 0 0 12px;">Your quotation is ready</h2>
      <p style="margin: 0 0 16px; color: #333;">
        We've priced your enquiry. The full quotation is attached as a PDF.
      </p>
      <p style="margin: 0 0 8px; color: #555; font-size: 14px;">
        Reference: <strong style="font-family: monospace;">${quoteRef}</strong>
      </p>
      <p style="margin: 0 0 24px; color: #555; font-size: 14px;">
        Valid until: <strong>${validDate}</strong>
      </p>
      <p style="color: #999; font-size: 12px; margin: 0;">
        Prices are frozen at issue. Replies to this address reach our sales team.
      </p>
    </div>
  `.trim()
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
