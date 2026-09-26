/**
 * MongoIdempotencyStore (Package A) — the Mongo-backed implementation of
 * the scaffold's IdempotencyStore interface (services/idempotencyStore.ts).
 *
 * The scaffold ships a MongoIdempotencyStore stub whose methods throw; this
 * replaces it. Wired in by db/mongo.connectMongo via setIdempotencyStore.
 *
 * The reservation race (reserve) is an insert against the unique `key`
 * index, catching the duplicate-key error (11000) and re-reading — never
 * find-then-insert, which races.
 */

import type {
  IdempotencyRecord,
  IdempotencyStore,
  IdempotentResponse,
  ReserveResult,
} from '../../services/idempotencyStore.js'
import { IdempotencyKey } from '../models/IdempotencyKey.js'

function toRecord(doc: {
  key: string
  method: string
  path: string
  requestHash: string
  response: IdempotentResponse | null
  createdAt: Date
  expiresAt: Date
}): IdempotencyRecord {
  return {
    key: doc.key,
    method: doc.method,
    path: doc.path,
    requestHash: doc.requestHash,
    response: doc.response,
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt,
  }
}

/** MongoDB duplicate-key error code. */
function isDuplicateKey(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: number }).code === 11000
}

export class MongoIdempotencyStore implements IdempotencyStore {
  async reserve(record: IdempotencyRecord): Promise<ReserveResult> {
    try {
      await IdempotencyKey.create({
        _id: record.key,
        key: record.key,
        method: record.method,
        path: record.path,
        requestHash: record.requestHash,
        response: record.response,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      })
      return { created: true, record: { ...record } }
    } catch (err) {
      if (!isDuplicateKey(err)) throw err
      // Someone else holds the reservation — read and return theirs.
      const existing = await IdempotencyKey.findById(record.key).lean<IdempotencyKeyDoc | null>()
      if (!existing) {
        // Raced with a TTL eviction between insert-fail and read; retry once.
        return this.reserve(record)
      }
      return { created: false, record: toRecord(existing) }
    }
  }

  async complete(
    key: string,
    response: IdempotentResponse
  ): Promise<IdempotencyRecord | null> {
    const updated = await IdempotencyKey.findByIdAndUpdate(
      key,
      { $set: { response } },
      { new: true }
    ).lean<IdempotencyKeyDoc | null>()
    return updated ? toRecord(updated) : null
  }

  async release(key: string): Promise<void> {
    await IdempotencyKey.deleteOne({ _id: key })
  }

  async getByKey(key: string): Promise<IdempotencyRecord | null> {
    const doc = await IdempotencyKey.findById(key).lean<IdempotencyKeyDoc | null>()
    if (!doc) return null
    // Expired records read as absent (TTL sweep may lag slightly).
    if (doc.expiresAt.getTime() <= Date.now()) return null
    return toRecord(doc)
  }

  async list(options?: { limit?: number }): Promise<IdempotencyRecord[]> {
    const docs = await IdempotencyKey.find({ expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .limit(options?.limit ?? 100)
      .lean<IdempotencyKeyDoc[]>()
    return docs.map(toRecord)
  }

  async purgeExpired(): Promise<number> {
    // The TTL index does the sweeping; nothing to do here.
    return 0
  }
}

// Local alias for the lean() generic above.
type IdempotencyKeyDoc = {
  key: string
  method: string
  path: string
  requestHash: string
  response: IdempotentResponse | null
  createdAt: Date
  expiresAt: Date
}
