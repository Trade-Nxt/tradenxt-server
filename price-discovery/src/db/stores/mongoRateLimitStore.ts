/**
 * Mongo-backed sliding-window rate limiter.
 *
 * One atomic findOneAndUpdate per hit, using the same aggregation-
 * pipeline shape the fixed-window fix introduced: match on _id alone and
 * let the pipeline decide, so an expired or absent document is never a
 * special case the filter has to catch (which is what produced the
 * E11000 after TTL expiry).
 *
 * It extended to a sliding window cleanly. The pipeline drops
 * out-of-window timestamps, appends this hit and caps retention, all
 * server-side in one round trip:
 *
 *   hits = slice(filter(hits, t > cutoff) ++ [now], -MAX_RETAINED_HITS)
 *
 * The verdict is then computed from the returned array by the shared
 * helper, so this store and the in-memory one cannot disagree.
 */

import { RateLimitBucket, type RateLimitBucketDoc } from '../models/RateLimitBucket.js'
import {
  MAX_RETAINED_HITS,
  verdictFrom,
  type RateLimitStore,
  type RateLimitVerdict,
} from '../../services/rateLimitStore.js'

function isDuplicateKey(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: number }).code === 11000
}

export class MongoRateLimitStore implements RateLimitStore {
  async hit(
    input: { key: string; limit: number; windowMs: number; now?: Date },
    attempt = 0
  ): Promise<RateLimitVerdict> {
    const nowMs = (input.now ?? new Date()).getTime()
    const cutoff = nowMs - input.windowMs

    try {
      const previous = await RateLimitBucket.findOneAndUpdate(
        { _id: input.key },
        [
          {
            $set: {
              hits: {
                $let: {
                  vars: {
                    kept: {
                      $filter: {
                        input: { $ifNull: ['$hits', []] },
                        as: 'h',
                        cond: { $gt: ['$$h', cutoff] },
                      },
                    },
                  },
                  in: {
                    $slice: [
                      {
                        // Record only a SERVED request — the same rule
                        // verdictFrom applies. Both evaluate the same
                        // predicate over the same array, so the document
                        // and the returned verdict cannot disagree.
                        $cond: [
                          { $lt: [{ $size: '$$kept' }, input.limit] },
                          { $concatArrays: ['$$kept', [nowMs]] },
                          '$$kept',
                        ],
                      },
                      -MAX_RETAINED_HITS,
                    ],
                  },
                },
              },
              // TTL target. Pushed forward on every hit, so a bucket is
              // swept one full window after its last request.
              expiresAt: new Date(nowMs + input.windowMs),
            },
          },
        ],
        // 'before', not 'after': the verdict depends on the history as it
        // stood BEFORE this request, and the post-state is ambiguous — an
        // array of exactly `limit` entries could mean either "allowed,
        // just appended" or "blocked, unchanged". findOneAndUpdate is
        // atomic, so this is the state immediately prior to this write
        // even under concurrency.
        { upsert: true, returnDocument: 'before' }
      ).lean<RateLimitBucketDoc | null>()

      const kept = (previous?.hits ?? []).filter((t) => t > cutoff)
      return verdictFrom(kept, input.limit, input.windowMs, nowMs)
    } catch (err) {
      // Two requests raced to create the same new key; one insert lost.
      // The bucket exists now, so a retry takes the update path.
      if (isDuplicateKey(err) && attempt < 2) {
        return this.hit(input, attempt + 1)
      }
      throw err
    }
  }

  async reset(key: string): Promise<void> {
    await RateLimitBucket.deleteOne({ _id: key })
  }
}
