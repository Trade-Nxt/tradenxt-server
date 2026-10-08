/**
 * Idempotency record storage — gap #2.
 *
 * The client sends `idempotencyKey` (a UUID generated once per form
 * submission). A key is reserved before the handler runs and completed
 * with the response afterwards, so a double-click, a network retry or a
 * flaky mobile connection replays the original answer instead of sending
 * a second OTP or issuing a second quote.
 *
 * Two states matter, and the record shape distinguishes them:
 *   - `response: null` — reserved, handler still running (in flight)
 *   - `response: {...}` — finished, this is what to replay
 *
 * The reservation is what makes concurrent duplicates safe, so `reserve`
 * MUST be atomic: one caller creates, everyone else sees the existing
 * record. In Mongo that is an insert against the unique index on `key`,
 * catching the duplicate-key error — never a find-then-insert.
 *
 * Only 2xx responses are kept. A failed request releases its reservation
 * so the buyer can fix the input and retry with the same key.
 */

import { config } from '../config.js'

export interface IdempotentResponse {
  status: number
  body: unknown
  headers?: Record<string, string>
}

export interface IdempotencyRecord {
  /** Client-generated UUID. Unique index. */
  key: string
  method: string
  path: string
  /** SHA-256 of the canonicalized request body — detects key reuse. */
  requestHash: string
  /** null while the handler is still running. */
  response: IdempotentResponse | null
  createdAt: Date
  /** TTL index target; 24h retention. */
  expiresAt: Date
}

export interface ReserveResult {
  /** True when this caller won the race and should run the handler. */
  created: boolean
  record: IdempotencyRecord
}

export interface IdempotencyStore {
  /**
   * Atomically claim `key`, or return the record that already holds it.
   * Mongo: insertOne against the unique index, catching code 11000 and
   * re-reading — NOT findOne followed by insertOne, which races.
   */
  reserve(record: IdempotencyRecord): Promise<ReserveResult>
  /** Attach the finished response. Mongo: updateOne({key}, {$set:{response}}). */
  complete(key: string, response: IdempotentResponse): Promise<IdempotencyRecord | null>
  /** Drop a reservation so the key can be retried. Mongo: deleteOne({key}). */
  release(key: string): Promise<void>

  // ─── Read side — also serves the Package B admin panel ─────
  /** One record by key. Expired records read as absent. */
  getByKey(key: string): Promise<IdempotencyRecord | null>
  /** Newest first. `limit` defaults to 100. */
  list(options?: { limit?: number }): Promise<IdempotencyRecord[]>

  /**
   * Drop expired records. Mongo does this itself via the TTL index; the
   * in-memory store needs it called, and the tests drive it directly.
   */
  purgeExpired(now?: Date): Promise<number>
}

/** Retention window for a key, as an absolute expiry from `now`. */
export function expiryFrom(now: Date): Date {
  return new Date(now.getTime() + config.idempotency.ttlMs)
}

/**
 * In-memory store. Single process, lost on restart — the same scaffold
 * pattern as rateLimit and the mail queue, and the same caveat: two
 * replicas do not share reservations, so this is a floor, not a ceiling.
 */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  private records = new Map<string, IdempotencyRecord>()

  private live(key: string, now: Date): IdempotencyRecord | null {
    const rec = this.records.get(key)
    if (!rec) return null
    if (rec.expiresAt.getTime() <= now.getTime()) {
      this.records.delete(key)
      return null
    }
    return rec
  }

  async reserve(record: IdempotencyRecord): Promise<ReserveResult> {
    // No await before the write — nothing can interleave, which is what
    // makes this atomic in a single process.
    const existing = this.live(record.key, record.createdAt)
    if (existing) return { created: false, record: { ...existing } }

    this.records.set(record.key, { ...record })
    return { created: true, record: { ...record } }
  }

  async complete(
    key: string,
    response: IdempotentResponse
  ): Promise<IdempotencyRecord | null> {
    const rec = this.records.get(key)
    if (!rec) return null
    rec.response = response
    return { ...rec }
  }

  async release(key: string): Promise<void> {
    this.records.delete(key)
  }

  async getByKey(key: string): Promise<IdempotencyRecord | null> {
    const rec = this.live(key, new Date())
    return rec ? { ...rec } : null
  }

  async list(options?: { limit?: number }): Promise<IdempotencyRecord[]> {
    const now = new Date()
    return [...this.records.values()]
      .filter((r) => r.expiresAt.getTime() > now.getTime())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, options?.limit ?? 100)
      .map((r) => ({ ...r }))
  }

  async purgeExpired(now: Date = new Date()): Promise<number> {
    let purged = 0
    for (const [key, rec] of this.records) {
      if (rec.expiresAt.getTime() <= now.getTime()) {
        this.records.delete(key)
        purged += 1
      }
    }
    return purged
  }
}

let store: IdempotencyStore = new InMemoryIdempotencyStore()

/**
 * Swap the backing store. db/mongo.connectMongo calls this with the
 * Mongo-backed store (src/db/stores/mongoIdempotencyStore.ts) once a
 * connection exists; the tests use it to start from a clean slate.
 */
export function setIdempotencyStore(next: IdempotencyStore): void {
  store = next
}

export function getIdempotencyStore(): IdempotencyStore {
  return store
}
