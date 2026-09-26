/**
 * mailQueue — durable outbound-mail jobs (Package A, Gap #3).
 *
 * Backs MongoMailQueueStore. Matches the MailJob shape from the scaffold's
 * MailQueueStore interface (services/mailQueue.ts).
 */

import mongoose, { Schema } from 'mongoose'
import { Collections } from '../collections.js'
import type { MailJob, MailJobStatus } from '../../services/mailQueue.js'

// Mongoose doc mirrors MailJob. `id` is stored as `_id`; the attachment's
// binary content is stored as a Buffer and restored to Uint8Array on read.
export interface MailJobDoc {
  _id: string
  quoteId: string
  to: string
  subject: string
  html: string
  attachment?: { filename: string; mimeType: string; content: Buffer }
  attempts: number
  status: MailJobStatus
  nextAttemptAt: Date
  lockedAt: Date | null
  lastError: string | null
  createdAt: Date
  updatedAt: Date
}

const AttachmentSchema = new Schema(
  {
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    content: { type: Buffer, required: true },
  },
  { _id: false }
)

const MailJobSchema = new Schema<MailJobDoc>(
  {
    _id: { type: String, required: true },
    quoteId: { type: String, required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, required: true },
    attachment: { type: AttachmentSchema, required: false },
    attempts: { type: Number, required: true, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'sending', 'sent', 'failed', 'dead'],
      required: true,
      default: 'pending',
    },
    nextAttemptAt: { type: Date, required: true },
    lockedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { _id: false, versionKey: false, collection: Collections.mailQueue }
)

// The worker's due-job scan: pending jobs ordered by when they're due.
MailJobSchema.index({ status: 1, nextAttemptAt: 1 })
// findActiveByQuoteId dedupe lookup.
MailJobSchema.index({ quoteId: 1, status: 1 })

/** Map a Mongo doc to the interface's MailJob (id ← _id, Buffer → Uint8Array). */
export function docToMailJob(doc: MailJobDoc): MailJob {
  return {
    id: doc._id,
    quoteId: doc.quoteId,
    to: doc.to,
    subject: doc.subject,
    html: doc.html,
    attachment: doc.attachment
      ? {
          filename: doc.attachment.filename,
          mimeType: doc.attachment.mimeType,
          content: new Uint8Array(doc.attachment.content),
        }
      : undefined,
    attempts: doc.attempts,
    status: doc.status,
    nextAttemptAt: doc.nextAttemptAt,
    lockedAt: doc.lockedAt,
    lastError: doc.lastError,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

/** Map an incoming MailJob's attachment to the Buffer-backed doc shape. */
export function mailJobAttachmentToDoc(
  att: MailJob['attachment']
): MailJobDoc['attachment'] {
  if (!att) return undefined
  return {
    filename: att.filename,
    mimeType: att.mimeType,
    content: Buffer.from(att.content),
  }
}

export const MailQueueJob =
  (mongoose.models[Collections.mailQueue] as mongoose.Model<MailJobDoc>) ??
  mongoose.model<MailJobDoc>(Collections.mailQueue, MailJobSchema)
