/**
 * lead — consent + contact audit trail from every RFQ submission (Gap #6).
 *
 * Written on /rfq/start; upsert keyed on email (returning buyers bump
 * lastSeenAt + push quoteRefs). consentGiven is always true here — a
 * request without consent is rejected before this write.
 *
 * The consent* fields (task 5) replace the earlier consent/consentTimestamp
 * pair and carry the evidence that makes the record defensible: when, by
 * which client, against which version of the wording. They are required
 * rather than optional, with empty string allowed where a value can be
 * genuinely unknown, so every audit row is shape-complete.
 *
 * The raw consent IP is NOT here — it lives in `consentIpAudit`, which
 * Mongo expires after 90 days. Mongo has no per-field TTL, so retaining
 * it here would have meant expiring the whole lead. `ipHash` stays.
 *
 * Lead documents predating task 5 lack these fields; they are backfilled
 * on that buyer's next /rfq/start, since the upsert $sets them every time.
 */

import mongoose, { Schema } from 'mongoose'
import { Collections } from '../collections.js'

export interface LeadDoc {
  _id: string // UUID
  email: string
  companyName: string
  mobile: string
  industry: string
  consentGiven: true
  consentedAt: Date
  consentUserAgent: string
  consentVersion: string
  ipHash: string // sha256 of client IP (privacy)
  quoteRefs: string[]
  firstSeenAt: Date
  lastSeenAt: Date
}

const LeadSchema = new Schema<LeadDoc>(
  {
    _id: { type: String, required: true },
    email: { type: String, required: true },
    companyName: { type: String, required: true },
    mobile: { type: String, required: true },
    industry: { type: String, required: true },
    consentGiven: { type: Boolean, required: true },
    consentedAt: { type: Date, required: true },
    consentUserAgent: { type: String, required: true },
    consentVersion: { type: String, required: true },
    ipHash: { type: String, required: true },
    quoteRefs: { type: [String], required: true, default: [] },
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
  },
  { _id: false, versionKey: false, collection: Collections.lead }
)

LeadSchema.index({ email: 1 }, { unique: true })

export const Lead =
  (mongoose.models[Collections.lead] as mongoose.Model<LeadDoc>) ??
  mongoose.model<LeadDoc>(Collections.lead, LeadSchema)
