/**
 * Mongo connection (Mongoose — team convention, locked decision).
 *
 * Connection policy:
 *   - Real mode is entered only when MONGO_URI is set (isRealMode.db).
 *   - Fail-fast on startup if Mongo is unreachable AND NODE_ENV=production.
 *   - In development, log a warning and continue in stub mode so the
 *     frontend team can run without a local Mongo.
 *   - Graceful shutdown on SIGTERM.
 *
 * On successful connect we swap the in-memory idempotency and mail-queue
 * stores for their Mongo-backed implementations (Package A), leaving the
 * scaffold's interfaces and callers untouched.
 */

import mongoose from 'mongoose'
import { config } from '../config.js'
import { setIdempotencyStore } from '../services/idempotencyStore.js'
import { MongoIdempotencyStore } from './stores/mongoIdempotencyStore.js'
import { setMailQueueStore, setQuoteStatusUpdater } from '../services/mailQueue.js'
import { MongoMailQueueStore } from './stores/mongoMailQueueStore.js'
import { markQuoteDelivered } from './stores/markQuoteDelivered.js'
import { setRateLimitStore } from '../services/rateLimitStore.js'
import { MongoRateLimitStore } from './stores/mongoRateLimitStore.js'
import { Counter } from './models/Counter.js'
import { RfqQuote } from './models/RfqQuote.js'

/** True when a MONGO_URI is explicitly configured (else stub mode). */
export const isRealMode = { db: !!process.env.MONGO_URI }

export const mongoStatus = {
  connected: false,
  uri: config.mongo.uri,
  db: config.mongo.db,
}

/**
 * Connect to Mongo when a URI is configured. Safe to call once on startup.
 * Resolves whether or not a connection is established — callers read
 * `mongoStatus.connected` to know which mode they're in.
 */
/**
 * One-shot migration: start the quoteRef sequence above any ref that
 * already exists.
 *
 * Without this, a database holding quotes from the old in-process counter
 * would start the new sequence at 1 and collide with them on the unique
 * index. Runs only when the counter is absent, so it is a no-op on every
 * boot after the first.
 *
 * Sorting by quoteRef string works because the numeric part is
 * zero-padded to a fixed width within a year.
 */
async function seedQuoteRefCounter(): Promise<void> {
  const existing = await Counter.findOne({ _id: 'quoteRef' }).lean()
  if (existing) return

  const lastQuote = await RfqQuote.findOne({}, { quoteRef: 1 })
    .sort({ quoteRef: -1 })
    .lean<{ quoteRef?: string } | null>()

  const parsed = Number.parseInt(lastQuote?.quoteRef?.split('-').pop() ?? '', 10)
  const startSeq = Number.isFinite(parsed) ? parsed : 0

  await Counter.create({ _id: 'quoteRef', seq: startSeq })
  // eslint-disable-next-line no-console
  console.log(`[mongo] quoteRef counter initialised at ${startSeq}`)
}

export async function connectMongo(): Promise<void> {
  if (!isRealMode.db) {
    // eslint-disable-next-line no-console
    console.warn(
      '[mongo] MONGO_URI not set — running with in-memory stubs (stub mode).'
    )
    mongoStatus.connected = false
    return
  }

  try {
    mongoose.set('strictQuery', true)
    await mongoose.connect(config.mongo.uri, { dbName: config.mongo.db })
    mongoStatus.connected = true
    // eslint-disable-next-line no-console
    console.log(`[mongo] connected → ${config.mongo.db}`)

    // Swap in the durable stores now that a connection exists.
    setIdempotencyStore(new MongoIdempotencyStore())
    setMailQueueStore(new MongoMailQueueStore())
    // Lets the retry worker mark a quote delivered without importing the
    // RfqQuote model into the mail queue.
    setQuoteStatusUpdater(markQuoteDelivered)
    setRateLimitStore(new MongoRateLimitStore())

    await seedQuoteRefCounter()

    mongoose.connection.on('disconnected', () => {
      mongoStatus.connected = false
      // eslint-disable-next-line no-console
      console.warn('[mongo] disconnected')
    })
    mongoose.connection.on('reconnected', () => {
      mongoStatus.connected = true
      // eslint-disable-next-line no-console
      console.log('[mongo] reconnected')
    })
  } catch (err) {
    mongoStatus.connected = false
    if (config.nodeEnv === 'production') {
      // eslint-disable-next-line no-console
      console.error('[mongo] connection failed in production — aborting startup', err)
      throw err
    }
    // eslint-disable-next-line no-console
    console.warn(
      '[mongo] connection failed in development — continuing in stub mode.',
      err instanceof Error ? err.message : err
    )
  }
}

/** Close the connection cleanly. Called on SIGTERM. */
export async function disconnectMongo(): Promise<void> {
  if (!mongoStatus.connected) return
  try {
    await mongoose.disconnect()
  } finally {
    mongoStatus.connected = false
  }
}
