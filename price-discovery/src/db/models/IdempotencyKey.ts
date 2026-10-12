/**
 * idempotencyKeys — persisted idempotency records (Package A, Gap #2).
 *
 * Backs MongoIdempotencyStore. Matches the IdempotencyRecord shape defined
 * by the scaffold's IdempotencyStore interface (idempotencyStore.ts).
 *
 * Indexes:
 *   { key: 1 } unique   — the reservation race depends on it (insert +
 *                         catch 11000, never find-then-insert)
 *   { expiresAt: 1 } TTL — Mongo drops records at the stored date (24h)
 */

import mongoose, { Schema } from 'mongoose'
import { Collections } from '../collections.js'
import type { IdempotentResponse } from '../../services/idempotencyStore.js'

export interface IdempotencyKeyDoc {
  _id: string // == key
  key: string
  method: string
  path: string
  requestHash: string
  response: IdempotentResponse | null
  createdAt: Date
  expiresAt: Date
}

const IdempotencyKeySchema = new Schema<IdempotencyKeyDoc>(
  {
    _id: { type: String, required: true },
    key: { type: String, required: true },
    method: { type: String, required: true },
    path: { type: String, required: true },
    requestHash: { type: String, required: true },
    response: { type: Schema.Types.Mixed, default: null },
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false, versionKey: false, collection: Collections.idempotencyKeys }
)

IdempotencyKeySchema.index({ key: 1 }, { unique: true })
IdempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const IdempotencyKey =
  (mongoose.models[Collections.idempotencyKeys] as mongoose.Model<IdempotencyKeyDoc>) ??
  mongoose.model<IdempotencyKeyDoc>(Collections.idempotencyKeys, IdempotencyKeySchema)
