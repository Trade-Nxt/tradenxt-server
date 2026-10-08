/**
 * MongoMailQueueStore (Package A) — Mongo-backed implementation of the
 * scaffold's MailQueueStore interface (services/mailQueue.ts). Wired in by
 * db/mongo.connectMongo via setMailQueueStore.
 *
 * claimDue MUST be a single atomic findOneAndUpdate, never find-then-update:
 * two workers racing on find-then-update would double-claim a job and
 * double-send the email. The op filters on pending + due, flips to sending,
 * sets lockedAt, and increments attempts (charged at claim so a crash
 * mid-send burns the attempt instead of looping) — all in one operation.
 */

import { config } from '../../config.js'
import type { MailJob, MailQueueStore } from '../../services/mailQueue.js'
import {
  MailQueueJob,
  docToMailJob,
  mailJobAttachmentToDoc,
  type MailJobDoc,
} from '../models/MailQueueJob.js'

export class MongoMailQueueStore implements MailQueueStore {
  async insert(job: MailJob): Promise<void> {
    await MailQueueJob.create({
      _id: job.id,
      quoteId: job.quoteId,
      to: job.to,
      subject: job.subject,
      html: job.html,
      attachment: mailJobAttachmentToDoc(job.attachment),
      attempts: job.attempts,
      status: job.status,
      nextAttemptAt: job.nextAttemptAt,
      lockedAt: job.lockedAt,
      lastError: job.lastError,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    })
  }

  async claimDue(now: Date): Promise<MailJob | null> {
    // Match due jobs that are either pending, OR stuck in `sending` because
    // the worker that claimed them died (stale lock). Filtering on `pending`
    // alone would strand crashed jobs forever — nothing else resets them.
    // recoverStale() also handles this on its own pass; claimDue covers the
    // job that comes due exactly when its lock goes stale.
    const staleCutoff = new Date(now.getTime() - config.mailQueue.staleLockMs)
    const claimed = await MailQueueJob.findOneAndUpdate(
      {
        nextAttemptAt: { $lte: now },
        $or: [
          { status: 'pending' },
          { status: 'sending', lockedAt: { $lt: staleCutoff } },
        ],
      },
      {
        $set: { status: 'sending', lockedAt: now, updatedAt: now },
        $inc: { attempts: 1 },
      },
      { returnDocument: 'after', sort: { nextAttemptAt: 1 } }
    ).lean<MailJobDoc | null>()
    return claimed ? docToMailJob(claimed) : null
  }

  async update(id: string, patch: Partial<MailJob>): Promise<MailJob | null> {
    const set: Record<string, unknown> = { updatedAt: patch.updatedAt ?? new Date() }
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'id' || k === 'attachment') continue
      set[k] = v
    }
    if (patch.attachment !== undefined) {
      set.attachment = mailJobAttachmentToDoc(patch.attachment)
    }
    const updated = await MailQueueJob.findByIdAndUpdate(
      id,
      { $set: set },
      { new: true }
    ).lean<MailJobDoc | null>()
    return updated ? docToMailJob(updated) : null
  }

  async findActiveByQuoteId(quoteId: string): Promise<MailJob | null> {
    const doc = await MailQueueJob.findOne({
      quoteId,
      status: { $in: ['pending', 'sending'] },
    }).lean<MailJobDoc | null>()
    return doc ? docToMailJob(doc) : null
  }

  async recoverStale(cutoff: Date): Promise<number> {
    const res = await MailQueueJob.updateMany(
      { status: 'sending', lockedAt: { $lte: cutoff } },
      {
        $set: {
          status: 'pending',
          lockedAt: null,
          lastError: 'worker died mid-send; re-queued',
          updatedAt: new Date(),
        },
      }
    )
    return res.modifiedCount ?? 0
  }

  async list(): Promise<MailJob[]> {
    const docs = await MailQueueJob.find({})
      .sort({ createdAt: -1 })
      .lean<MailJobDoc[]>()
    return docs.map(docToMailJob)
  }

  async get(id: string): Promise<MailJob | null> {
    const doc = await MailQueueJob.findById(id).lean<MailJobDoc | null>()
    return doc ? docToMailJob(doc) : null
  }
}
