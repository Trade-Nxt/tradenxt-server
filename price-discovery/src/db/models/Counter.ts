/**
 * counter — durable, atomically-incremented sequences.
 *
 * Replaces the in-process `let counter = 100` that used to generate
 * quoteRefs. That reset on every restart, so the first quote after any
 * deploy or crash re-used a ref that already existed, hit the unique
 * index on rfqQuote.quoteRef, and 500'd /rfq/verify — after the buyer's
 * OTP had already been spent. It would also have collided constantly
 * across replicas, since each process had its own counter.
 *
 * `findOneAndUpdate` with `$inc` and `upsert` is atomic in Mongo, so two
 * concurrent quotes on two instances cannot draw the same number.
 */

import mongoose, { Schema } from 'mongoose'

const COLLECTION = 'counter'

export interface CounterDoc {
  /** Sequence name, e.g. "quoteRef". */
  _id: string
  seq: number
}

const CounterSchema = new Schema<CounterDoc>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { _id: false, versionKey: false, collection: COLLECTION }
)

export const Counter =
  (mongoose.models[COLLECTION] as mongoose.Model<CounterDoc>) ??
  mongoose.model<CounterDoc>(COLLECTION, CounterSchema)

/**
 * Next value in a sequence. Atomic — never returns the same number twice,
 * across concurrent calls or across processes.
 */
export async function nextSequence(name: string): Promise<number> {
  const doc = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ).lean<CounterDoc>()
  return doc.seq
}
