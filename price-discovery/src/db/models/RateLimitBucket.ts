/**
 * rateLimitBucket — Mongo backing for rate limiting (Package A, Gap #1).
 *
 * The handoff prefers Redis (atomic INCR + EXPIRE). Redis isn't available
 * here, so this is the documented Mongo fallback.
 *
 * Shape change (task 4): the original document was a fixed-window
 * counter, `{ count, expiresAt }`. It now holds the timestamps of recent
 * hits so the limiter can slide the window instead of resetting it — a
 * fixed window lets a caller spend two full allowances either side of a
 * boundary.
 *
 * No migration needed: buckets are ephemeral, TTL-swept one window after
 * the last hit (an hour at most), and the update pipeline reads `hits`
 * through `$ifNull`, so a legacy `{ count }` document is simply treated
 * as having no history and refilled on its next request.
 */

import mongoose, { Schema } from 'mongoose'

const COLLECTION = 'rateLimitBucket'

export interface RateLimitBucketDoc {
  /** Rate-limit key, e.g. "ip:1.2.3.4:/rfq/start". */
  _id: string
  /**
   * Epoch-millisecond timestamps of retained hits, oldest first. Capped
   * at MAX_RETAINED_HITS by the update pipeline so one document cannot
   * grow without bound under attack.
   */
  hits: number[]
  /** TTL target; pushed forward on every hit. */
  expiresAt: Date
}

const RateLimitBucketSchema = new Schema<RateLimitBucketDoc>(
  {
    _id: { type: String, required: true },
    hits: { type: [Number], required: true, default: [] },
    expiresAt: { type: Date, required: true },
  },
  { _id: false, versionKey: false, collection: COLLECTION, strict: false }
)

RateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const RateLimitBucket =
  (mongoose.models[COLLECTION] as mongoose.Model<RateLimitBucketDoc>) ??
  mongoose.model<RateLimitBucketDoc>(COLLECTION, RateLimitBucketSchema)
