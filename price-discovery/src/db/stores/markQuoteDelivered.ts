/**
 * Marks a quote delivered after the mail-retry worker sends it.
 *
 * Wired into the mail queue by db/mongo.connectMongo via
 * setQuoteStatusUpdater. It lives here, beside the other Mongo stores,
 * rather than in quoteOrchestrator — that module imports db/mongo for
 * mongoStatus, so putting it there and importing it from db/mongo would
 * close an import cycle.
 *
 * Idempotent: re-running it on an already-delivered quote is a no-op, so
 * a duplicated worker tick cannot corrupt the record.
 */

import { RfqQuote } from '../models/RfqQuote.js'

/**
 * Statuses a queued delivery can legitimately advance from.
 *
 * Guarding on these means a quote an admin rejected while the mail sat in
 * the queue is never flipped to 'delivered' by a late worker tick. The
 * quote is addressed by `quoteRef` — the mail job calls that field
 * `quoteId`, and it carries the quoteRef value.
 */
const DELIVERABLE_FROM = ['pending_delivery', 'approved'] as const

export async function markQuoteDelivered(quoteRef: string): Promise<void> {
  await RfqQuote.updateOne(
    { quoteRef, status: { $in: DELIVERABLE_FROM } },
    { $set: { status: 'delivered', deliveredAt: new Date() } }
  )
}
