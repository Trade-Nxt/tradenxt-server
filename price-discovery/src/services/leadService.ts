/**
 * Lead capture — gap #6 consent audit trail.
 *
 * Written on /rfq/start (capture intent even if the OTP is never
 * verified). Upsert keyed on email — returning buyers bump lastSeenAt
 * rather than duplicating. quoteRef is appended later on verify.
 *
 * No-ops in stub mode (no Mongo), so the credential-free dev flow runs.
 *
 * Consent is a correctness gate, not a guard: if this write throws, the
 * request fails. Recording an enquiry whose consent we could not persist
 * is exactly the record we would need and not have.
 *
 * PRIVACY: the lead keeps `ipHash` (sha256) permanently. The RAW consent
 * IP is written separately to `consentIpAudit`, which Mongo expires after
 * 90 days — Mongo has no per-field TTL, so keeping the raw address here
 * would have meant expiring the whole lead. If policy shifts to hash-only,
 * drop that collection and its writer; this file needs no change.
 */

import { createHash, randomUUID } from 'node:crypto'
import { mongoStatus } from '../db/mongo.js'
import { Lead } from '../db/models/Lead.js'
import { ConsentIpAudit } from '../db/models/ConsentIpAudit.js'
import type { ConsentAudit } from './consentAudit.js'

/** sha256 of the client IP — stored for audit without keeping raw IPs. */
export function hashIp(ip: string): string {
  return createHash('sha256').update(ip).digest('hex')
}

export interface LeadOnStartInput {
  email: string
  companyName: string
  mobile: string
  industry: string
  ipHash: string
  consent: ConsentAudit
}

function isDuplicateKey(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: number }).code === 11000
}

/** The upsert as a value, so it can be inspected without a database. */
export interface LeadUpsertOp {
  filter: { email: string }
  update: {
    $setOnInsert: Record<string, unknown>
    $set: Record<string, unknown>
  }
}

type LeadUpsertExecutor = (op: LeadUpsertOp) => Promise<void>

/** Default executor: Mongo, or a no-op in stub mode. */
async function mongoUpsertExecutor(op: LeadUpsertOp): Promise<void> {
  if (!mongoStatus.connected) return
  await Lead.updateOne(op.filter, op.update, { upsert: true })
}

let upsertExecutor: LeadUpsertExecutor = mongoUpsertExecutor

/**
 * Test seam, in the spirit of setQuoteStatusUpdater in the mail queue.
 *
 * It swaps the EXECUTOR, not the write path: buildLeadUpsert still
 * composes the one and only upsert, and writeLead still owns the
 * duplicate-key retry above it. Deliberately placed BELOW the retry —
 * a seam above it would let a test pass whether or not the retry existed.
 */
export function setLeadUpsertExecutor(next: LeadUpsertExecutor): void {
  upsertExecutor = next
}

export function resetLeadUpsertExecutor(): void {
  upsertExecutor = mongoUpsertExecutor
}

/**
 * Compose the upsert. Pure, so the shape can be asserted directly.
 *
 * The consent fields go in `$set`, NOT `$setOnInsert`: a returning buyer
 * consents again on every submission and the record must reflect the most
 * recent one. They were in `$setOnInsert` before task 5, which silently
 * froze a returning buyer's consent at their first-ever submission.
 * tests/consent.ts guards this — if you move them back, it fails.
 *
 * Note this means the document holds LATEST consent, not a history of
 * every consent event. Per-submission history is an append-only
 * collection, not more fields here (see gap #6.1 in CLAUDE.md).
 */
export function buildLeadUpsert(input: LeadOnStartInput, now: Date): LeadUpsertOp {
  return {
    filter: { email: input.email },
    update: {
      $setOnInsert: {
        _id: randomUUID(),
        email: input.email,
        firstSeenAt: now,
        quoteRefs: [],
      },
      $set: {
        companyName: input.companyName,
        mobile: input.mobile,
        industry: input.industry,
        ipHash: input.ipHash,
        lastSeenAt: now,
        consentGiven: input.consent.consentGiven,
        consentedAt: input.consent.consentedAt,
        consentUserAgent: input.consent.consentUserAgent,
        consentVersion: input.consent.consentVersion,
      },
    },
  }
}

/** The one and only lead write path. Everything else routes through here. */
async function writeLead(input: LeadOnStartInput, attempt = 0): Promise<void> {
  try {
    await upsertExecutor(buildLeadUpsert(input, new Date()))
  } catch (err) {
    // Two first-time submissions from the same email can race: both
    // upserts try to insert and one loses against the unique index on
    // email. The document exists now, so a retry takes the update path.
    if (isDuplicateKey(err) && attempt < 2) return writeLead(input, attempt + 1)
    throw err
  }
}

// ─── Raw consent IP (90-day retention) ───────────────────────

/** The raw-IP audit record, as a value, for the same reason as above. */
export interface ConsentIpAuditRecord {
  _id: string
  leadEmail: string
  consentedAt: Date
  consentIp: string
}

type ConsentIpAuditWriter = (record: ConsentIpAuditRecord) => Promise<void>

async function mongoConsentIpAuditWriter(record: ConsentIpAuditRecord): Promise<void> {
  if (!mongoStatus.connected) return
  await ConsentIpAudit.create(record)
}

let consentIpAuditWriter: ConsentIpAuditWriter = mongoConsentIpAuditWriter

/** Test seam, mirroring setLeadUpsertExecutor. */
export function setConsentIpAuditWriter(next: ConsentIpAuditWriter): void {
  consentIpAuditWriter = next
}

export function resetConsentIpAuditWriter(): void {
  consentIpAuditWriter = mongoConsentIpAuditWriter
}

/**
 * Record (or refresh) a lead on RFQ start, then the raw consent IP.
 *
 * Order matters: the lead first, the raw IP second. The lead is the
 * record that must exist; the IP audit points at it by email.
 *
 * Neither write fails open. Consent is a correctness gate — an enquiry
 * whose consent evidence we could not persist is exactly the record we
 * would later need and not have — so a throw from either propagates and
 * the request fails.
 */
export async function recordLeadOnStart(input: LeadOnStartInput): Promise<void> {
  await writeLead(input)

  await consentIpAuditWriter({
    _id: randomUUID(),
    leadEmail: input.email,
    consentedAt: input.consent.consentedAt,
    consentIp: input.consent.consentIp,
  })
}

/** Append a generated quoteRef to the lead after a successful /rfq/verify. */
export async function appendLeadQuoteRef(email: string, quoteRef: string): Promise<void> {
  if (!mongoStatus.connected) return
  await Lead.updateOne(
    { email },
    { $addToSet: { quoteRefs: quoteRef }, $set: { lastSeenAt: new Date() } }
  )
}
