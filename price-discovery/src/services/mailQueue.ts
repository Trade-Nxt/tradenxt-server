/**
 * Mail retry queue — gap #3.
 *
 * The failure this exists for: the buyer's OTP is consumed, the quote is
 * priced and frozen, and then SMTP is down. Without a queue the request
 * 500s, the OTP is gone, and the PDF is never delivered — an angry buyer
 * with no path to recovery. With one, `deliverQuote` hands the message to
 * the queue, the buyer is told the quotation is on its way, and a worker
 * keeps trying.
 *
 * Shape of a job is deliberately provider-neutral (`OutboundMail` plus
 * bookkeeping), so a retry replays exactly the bytes the first attempt
 * would have sent — no re-rendering the PDF, no risk of the copy drifting
 * between attempts.
 *
 * Storage sits behind `MailQueueStore`. The in-memory implementation here
 * follows the same scaffold pattern as rateLimit / idempotency: correct
 * for a single process, wrong for a replica set. Package A swaps it for a
 * Mongo-backed store (`Collections.mailQueue`) without touching callers —
 * see the notes on each method for the query each one becomes.
 *
 * NOT queued: OTP mail. A verification code retried five minutes later is
 * useless — it expires in ten and the buyer is sitting on the form right
 * now. OTP send failures still throw so /rfq/start returns an error the
 * buyer can act on by resubmitting.
 */

import { randomUUID } from 'node:crypto'
import { config } from '../config.js'
import type { OutboundMail } from './mailer.js'
import { sendOutboundMail } from './mailer.js'

/**
 * `pending` covers "waiting for its first go" and "last attempt failed,
 * backing off" alike — `lastError` and `attempts` say which. `failed` is
 * reserved for an operator cancelling a job from /admin/mail-queue
 * (Package B); the worker never writes it. `dead` is the terminal state
 * after `maxAttempts`.
 */
export type MailJobStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'dead'

export interface MailJob {
  id: string
  /** Quote this message belongs to — `quoteRef`, our public quote id. */
  quoteId: string
  to: string
  subject: string
  html: string
  attachment?: OutboundMail['attachment']
  /** Worker attempts made so far. The inline send that enqueued is not counted. */
  attempts: number
  status: MailJobStatus
  nextAttemptAt: Date
  /** When the current `sending` claim was taken; null otherwise. */
  lockedAt: Date | null
  lastError: string | null
  createdAt: Date
  updatedAt: Date
}

/**
 * Backoff between attempts, indexed by attempts already made.
 * [0] is the wait between the inline failure and the first worker retry.
 *
 * So: enqueue → 1m → attempt 1 → 5m → attempt 2 → 15m → attempt 3 → 1h →
 * attempt 4 → 6h → attempt 5 → dead. Five delays, five worker attempts,
 * roughly 7.5 hours of trying before we give up.
 */
const BACKOFF_MS = [
  1 * 60 * 1000,
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
  6 * 60 * 60 * 1000,
] as const

function backoffFor(attempts: number): number {
  return BACKOFF_MS[Math.min(attempts, BACKOFF_MS.length - 1)]
}

// ─── Store ───────────────────────────────────────────────────

export interface MailQueueStore {
  insert(job: MailJob): Promise<void>
  /**
   * Atomically move one due `pending` job to `sending` and return it.
   * Atomicity is what stops two workers sending the same mail twice, so
   * the Mongo version MUST be a single findOneAndUpdate, not find-then-update.
   */
  claimDue(now: Date): Promise<MailJob | null>
  update(id: string, patch: Partial<MailJob>): Promise<MailJob | null>
  /** Any job for this quote that is still in flight (`pending` or `sending`). */
  findActiveByQuoteId(quoteId: string): Promise<MailJob | null>
  /**
   * Return jobs stuck in `sending` since before `cutoff` to `pending`.
   * Returns how many were recovered.
   */
  recoverStale(cutoff: Date): Promise<number>
  /** Newest first. Backs /admin/mail-queue (Package B) and the tests. */
  list(): Promise<MailJob[]>
  get(id: string): Promise<MailJob | null>
}

/**
 * In-memory store. Single-process only — jobs are lost on restart, which
 * for the scaffold is acceptable and for production is not.
 *
 * `claimDue` is atomic here for free: node runs one tick at a time and
 * this method never awaits, so no other claim can interleave.
 */
export class InMemoryMailQueueStore implements MailQueueStore {
  private jobs = new Map<string, MailJob>()

  async insert(job: MailJob): Promise<void> {
    this.jobs.set(job.id, job)
  }

  async claimDue(now: Date): Promise<MailJob | null> {
    for (const job of this.jobs.values()) {
      if (job.status !== 'pending') continue
      if (job.nextAttemptAt.getTime() > now.getTime()) continue
      job.status = 'sending'
      job.lockedAt = now
      job.attempts += 1 // charged at claim, so a crash mid-send cannot loop forever
      job.updatedAt = now
      return { ...job }
    }
    return null
  }

  async update(id: string, patch: Partial<MailJob>): Promise<MailJob | null> {
    const job = this.jobs.get(id)
    if (!job) return null
    Object.assign(job, patch, { updatedAt: patch.updatedAt ?? new Date() })
    return { ...job }
  }

  async findActiveByQuoteId(quoteId: string): Promise<MailJob | null> {
    for (const job of this.jobs.values()) {
      if (job.quoteId !== quoteId) continue
      if (job.status === 'pending' || job.status === 'sending') return { ...job }
    }
    return null
  }

  async recoverStale(cutoff: Date): Promise<number> {
    let recovered = 0
    for (const job of this.jobs.values()) {
      if (job.status !== 'sending') continue
      if (job.lockedAt && job.lockedAt.getTime() > cutoff.getTime()) continue
      job.status = 'pending'
      job.lockedAt = null
      job.lastError = 'worker died mid-send; re-queued'
      job.updatedAt = new Date()
      recovered += 1
    }
    return recovered
  }

  async list(): Promise<MailJob[]> {
    return [...this.jobs.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((j) => ({ ...j }))
  }

  async get(id: string): Promise<MailJob | null> {
    const job = this.jobs.get(id)
    return job ? { ...job } : null
  }
}

let store: MailQueueStore = new InMemoryMailQueueStore()

/** Swap the backing store — Mongo in Package A, a fresh store per test. */
export function setMailQueueStore(next: MailQueueStore): void {
  store = next
}

export function getMailQueueStore(): MailQueueStore {
  return store
}

// ─── Quote status callback ───────────────────────────────────

/**
 * Called with a job's `quoteId` after the worker delivers it, so the
 * quote record can be marked delivered.
 *
 * Injected rather than imported: this module knows about messages, not
 * about quotes, and importing the RfqQuote model here would drag the
 * whole persistence layer into the queue (and into every test that
 * touches it). Package A wires the Mongo implementation in from
 * db/mongo.connectMongo; in stub mode nothing is set and the call is
 * skipped.
 */
export type QuoteStatusUpdater = (quoteId: string) => Promise<void>

let quoteStatusUpdater: QuoteStatusUpdater | null = null

export function setQuoteStatusUpdater(next: QuoteStatusUpdater | null): void {
  quoteStatusUpdater = next
}

// ─── Enqueue ─────────────────────────────────────────────────

/**
 * Park a message that failed its inline send.
 *
 * Deduplicated per quote: if a job for this quote is already pending or
 * sending, we don't add a second one. Without that, an admin re-approving
 * a held quote while the first job is mid-backoff would mail the buyer twice.
 */
export async function enqueueMail(input: {
  quoteId: string
  mail: OutboundMail
  lastError: string
  now?: Date
}): Promise<MailJob> {
  const now = input.now ?? new Date()

  const existing = await store.findActiveByQuoteId(input.quoteId)
  if (existing) {
    // eslint-disable-next-line no-console
    console.warn(
      `[mailQueue] quote ${input.quoteId} already has job ${existing.id} in flight — not enqueuing again`
    )
    return existing
  }

  const job: MailJob = {
    id: randomUUID(),
    quoteId: input.quoteId,
    to: input.mail.to,
    subject: input.mail.subject,
    html: input.mail.html,
    attachment: input.mail.attachment,
    attempts: 0,
    status: 'pending',
    nextAttemptAt: new Date(now.getTime() + backoffFor(0)),
    lockedAt: null,
    lastError: input.lastError,
    createdAt: now,
    updatedAt: now,
  }

  await store.insert(job)
  // eslint-disable-next-line no-console
  console.warn(
    `[mailQueue] queued ${job.id} for quote ${job.quoteId} → ${job.to}; first retry at ${job.nextAttemptAt.toISOString()} (${input.lastError})`
  )
  return job
}

/** Rebuild the sendable message from a stored job. */
function toOutboundMail(job: MailJob): OutboundMail {
  return {
    to: job.to,
    // The job stores the address, not the display name; the buyer's
    // company name lives on the quote. Address-only is fine for a retry.
    toName: job.to,
    subject: job.subject,
    html: job.html,
    attachment: job.attachment,
    stubNote: `retry ${job.attempts} of queued job ${job.id}`,
  }
}

// ─── Worker ──────────────────────────────────────────────────

/**
 * One pass: recover crashed claims, then drain up to `batchSize` due jobs.
 *
 * `now` is injectable so tests can walk the backoff schedule without
 * waiting 7.5 hours of wall clock.
 */
export async function runMailQueueTick(now: Date = new Date()): Promise<{
  recovered: number
  sent: number
  requeued: number
  dead: number
}> {
  const result = { recovered: 0, sent: 0, requeued: 0, dead: 0 }

  result.recovered = await store.recoverStale(
    new Date(now.getTime() - config.mailQueue.staleLockMs)
  )

  for (let i = 0; i < config.mailQueue.batchSize; i += 1) {
    const job = await store.claimDue(now)
    if (!job) break

    try {
      await sendOutboundMail(toOutboundMail(job))
      await store.update(job.id, {
        status: 'sent',
        lockedAt: null,
        lastError: null,
        updatedAt: now,
      })
      result.sent += 1

      // The inline send marks the quote delivered itself; a retry has to
      // do it here, or a quote rescued by the queue stays 'approved'
      // forever and the admin panel under-reports. Failure to update must
      // NOT fail the job — the mail is already gone, and re-sending it to
      // fix a status write would mail the buyer twice.
      if (quoteStatusUpdater && job.quoteId) {
        try {
          await quoteStatusUpdater(job.quoteId)
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error(
            `[mailQueue] delivered ${job.id} but could not mark quote ${job.quoteId} delivered: ${(err as Error).message}`
          )
        }
      }
      // eslint-disable-next-line no-console
      console.log(
        `[mailQueue] sent ${job.id} for quote ${job.quoteId} on attempt ${job.attempts}`
      )
    } catch (err) {
      const message = (err as Error).message
      const exhausted = job.attempts >= config.mailQueue.maxAttempts

      await store.update(job.id, {
        status: exhausted ? 'dead' : 'pending',
        lockedAt: null,
        lastError: message,
        nextAttemptAt: exhausted
          ? job.nextAttemptAt
          : new Date(now.getTime() + backoffFor(job.attempts)),
        updatedAt: now,
      })

      if (exhausted) {
        result.dead += 1
        // eslint-disable-next-line no-console
        console.error(
          `[mailQueue] job ${job.id} for quote ${job.quoteId} DEAD after ${job.attempts} attempts: ${message}`
        )
      } else {
        result.requeued += 1
        // eslint-disable-next-line no-console
        console.warn(
          `[mailQueue] job ${job.id} attempt ${job.attempts} failed (${message}); next in ${Math.round(backoffFor(job.attempts) / 1000)}s`
        )
      }
    }
  }

  return result
}

let timer: NodeJS.Timeout | null = null

/**
 * Start the background worker. Idempotent — calling twice is a no-op, so
 * mounting the router in a host app that also imports this is safe.
 *
 * The timer is unref'd: a pending retry should not keep a process alive
 * that is otherwise finished.
 */
export function startMailQueueWorker(): void {
  if (timer) return

  timer = setInterval(() => {
    void runMailQueueTick().catch((err: Error) => {
      // A throw here would kill the interval and silently stop all retries.
      // eslint-disable-next-line no-console
      console.error(`[mailQueue] tick failed: ${err.message}`)
    })
  }, config.mailQueue.tickMs)

  timer.unref?.()

  // eslint-disable-next-line no-console
  console.log(
    `[mailQueue] worker started (every ${config.mailQueue.tickMs / 1000}s, max ${config.mailQueue.maxAttempts} attempts)`
  )
}

export function stopMailQueueWorker(): void {
  if (!timer) return
  clearInterval(timer)
  timer = null
}
