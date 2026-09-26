/**
 * rfqOtp — short-lived, auto-expiring OTP records (Package A).
 *
 * Persists what was a Map in otpService. TTL index on expiresAt evicts
 * expired codes automatically (expiresAt = now + OTP_EXPIRES_IN_SECONDS,
 * 10 min default).
 */

import mongoose, { Schema } from 'mongoose'
import { Collections } from '../collections.js'
import type { RfqStartRequest } from '../../../shared/api-contracts.js'

export interface RfqOtpDoc {
  _id: string // rfqId (UUID)
  /**
   * bcrypt hash of the OTP, never the code itself. Read access to this
   * collection must not be enough to verify someone else's RFQ.
   */
  codeHash: string
  email: string
  payload: RfqStartRequest
  used: boolean
  expiresAt: Date
  createdAt: Date
}

const RfqOtpSchema = new Schema<RfqOtpDoc>(
  {
    _id: { type: String, required: true },
    codeHash: { type: String, required: true },
    email: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    used: { type: Boolean, required: true, default: false },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false, versionKey: false, collection: Collections.rfqOtp }
)

// TTL: Mongo removes the doc once expiresAt passes.
RfqOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const RfqOtp =
  (mongoose.models[Collections.rfqOtp] as mongoose.Model<RfqOtpDoc>) ??
  mongoose.model<RfqOtpDoc>(Collections.rfqOtp, RfqOtpSchema)
