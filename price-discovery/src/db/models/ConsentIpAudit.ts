/**
 * consentIpAudit — the raw client IP captured at consent time, held for
 * 90 days and then swept by Mongo.
 *
 * WHY A SEPARATE COLLECTION. Mongo has no per-field TTL: an index expires
 * whole documents, never individual fields. Keeping the raw IP on `lead`
 * would have left two options, both rejected — a TTL index on
 * `lead.consentedAt`, which deletes the entire lead at 90 days, or a
 * scheduled job unsetting the field, which is a moving part with its own
 * failure modes. Splitting the raw address into its own document lets
 * Mongo expire exactly the sensitive value and nothing else, with no
 * worker to run or monitor.
 *
 * THE 90 DAYS is the evidence window: long enough to answer a dispute
 * about a specific enquiry, short enough that we are not indefinitely
 * warehousing addresses. The lead keeps `ipHash` permanently, so
 * long-range analytics still work without retaining anything identifying.
 *
 * IF POLICY SHIFTS TO HASH-ONLY, drop this collection outright. The lead
 * schema does not reference it, so nothing else changes — no migration,
 * no field removal, no code beyond deleting the writer.
 */

import mongoose, { Schema } from 'mongoose'

const COLLECTION = 'consentIpAudit'

/** 90 days, in seconds. */
export const CONSENT_IP_RETENTION_SECONDS = 7776000

export interface ConsentIpAuditDoc {
  _id: string
  /** The lead this consent belongs to, by email — the lead's natural key. */
  leadEmail: string
  /** Sweep target. Mongo deletes the document 90 days after this instant. */
  consentedAt: Date
  consentIp: string
}

const ConsentIpAuditSchema = new Schema<ConsentIpAuditDoc>(
  {
    _id: { type: String, required: true },
    leadEmail: { type: String, required: true },
    consentedAt: { type: Date, required: true },
    consentIp: { type: String, required: true },
  },
  { _id: false, versionKey: false, collection: COLLECTION }
)

// TTL: expireAfterSeconds counts FROM the stored date, so this deletes
// each record 90 days after the consent it documents — not 90 days after
// insertion, and not at a fixed wall-clock date.
ConsentIpAuditSchema.index(
  { consentedAt: 1 },
  { expireAfterSeconds: CONSENT_IP_RETENTION_SECONDS }
)

// Lookups are "show me the consent IPs for this buyer", newest first.
ConsentIpAuditSchema.index({ leadEmail: 1, consentedAt: -1 })

export const ConsentIpAudit =
  (mongoose.models[COLLECTION] as mongoose.Model<ConsentIpAuditDoc>) ??
  mongoose.model<ConsentIpAuditDoc>(COLLECTION, ConsentIpAuditSchema)
