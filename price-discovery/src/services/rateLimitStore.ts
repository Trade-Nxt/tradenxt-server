/**
 * Rate-limit storage — gap #1.
 *
 * Sliding window, not fixed window. A fixed window lets a caller spend
 * its whole allowance at 14:59 and the next window's allowance at 15:01
 * — double the intended rate across the boundary. A sliding window keeps
 * the timestamps of recent hits and counts only those still inside the
 * window, so the limit holds across every instant, not just per bucket.
 *
 * The store owns the whole verdict (allowed / count / retryAfterMs)
 * rather than returning raw state for the caller to interpret. The Mongo
 * implementation decides in a single atomic operation, and splitting the
 * decision across a read and a later comparison would reintroduce the
 * race that operation exists to close.
 *
 * Lifted to an interface (Option A) rather than gated inline on
 * mongoStatus.connected (Option B): the fail-open policy is only
 * meaningful if a failing backend can be tested, and an inline gate gives
 * nothing to inject a failure into.
 */

export interface RateLimitVerdict {
  /** False when this request should be rejected. */
  allowed: boolean
  /** Hits inside the window, including this one. */
  count: number
  /** Milliseconds until the caller is under the limit again. 0 when allowed. */
  retryAfterMs: number
}

export interface RateLimitStore {
  /**
   * Record one hit against `key` and report whether it is allowed.
   *
   * Implementations MUST be atomic per key: two concurrent calls must
   * both be counted. `now` is injectable so tests can walk a window
   * without sleeping.
   */
  hit(input: {
    key: string
    limit: number
    windowMs: number
    now?: Date
  }): Promise<RateLimitVerdict>

  /** Drop a key's history. Used by tests; handy for support unblocking an IP. */
  reset(key: string): Promise<void>
}

/**
 * Bound on retained timestamps per key, so a hammering caller cannot
 * grow one document without limit. MUST stay comfortably above the
 * largest configured `limit`, or counts would be clipped and the limiter
 * would under-count. Largest configured limit today is 60.
 */
export const MAX_RETAINED_HITS = 200

/**
 * Shared verdict maths, so the in-memory and Mongo stores cannot drift.
 *
 * `kept` is the in-window history BEFORE this request is recorded, oldest
 * first.
 *
 * Only SERVED requests are recorded. Counting rejected ones too would let
 * a client that retries early extend its own lockout, which would make
 * Retry-After a hint rather than a promise — we publish that number in a
 * header and a contract field, so a caller that waits exactly that long
 * must get through. The 429 itself is the cost of hammering; it does not
 * also need to deepen the hole.
 *
 * When blocked, capacity returns once enough of the oldest hits age out:
 * with `kept.length` in the window and a limit of `limit`, that is
 * `kept.length - limit + 1` of them, so the deciding timestamp sits at
 * index `kept.length - limit`.
 */
export function verdictFrom(
  kept: number[],
  limit: number,
  windowMs: number,
  nowMs: number
): RateLimitVerdict {
  if (kept.length < limit) {
    return { allowed: true, count: kept.length + 1, retryAfterMs: 0 }
  }

  const decidingIndex = Math.min(kept.length - limit, kept.length - 1)
  const retryAfterMs = Math.max(kept[decidingIndex] + windowMs - nowMs, 0)
  return { allowed: false, count: kept.length, retryAfterMs }
}

/**
 * In-memory store. Single process, lost on restart — same caveat as the
 * other scaffold stores: two replicas do not share counters, so it is a
 * floor, not a ceiling. Used in stub mode and by the tests.
 */
export class InMemoryRateLimitStore implements RateLimitStore {
  private keys = new Map<string, number[]>()

  async hit(input: {
    key: string
    limit: number
    windowMs: number
    now?: Date
  }): Promise<RateLimitVerdict> {
    const nowMs = (input.now ?? new Date()).getTime()
    const cutoff = nowMs - input.windowMs

    // No await before the write, so nothing can interleave — the
    // single-process equivalent of the Mongo pipeline's atomicity.
    const kept = (this.keys.get(input.key) ?? []).filter((t) => t > cutoff)
    const verdict = verdictFrom(kept, input.limit, input.windowMs, nowMs)

    // Only a served request is recorded; see verdictFrom.
    if (verdict.allowed) kept.push(nowMs)
    this.keys.set(input.key, kept.slice(-MAX_RETAINED_HITS))

    return verdict
  }

  async reset(key: string): Promise<void> {
    this.keys.delete(key)
  }
}

let store: RateLimitStore = new InMemoryRateLimitStore()

/** Swap the backing store. db/mongo.connectMongo installs the Mongo one. */
export function setRateLimitStore(next: RateLimitStore): void {
  store = next
}

export function getRateLimitStore(): RateLimitStore {
  return store
}
