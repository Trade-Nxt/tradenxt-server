// Per-IP sliding-window rate limiting — gap #1. Run: npm run test:rate-limit
//
// Drives the real middleware through a real Express app on an ephemeral
// port. The clock is injected into the store rather than slept on, so a
// 15-minute window is walked in milliseconds.
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { ErrorCodes } from '../shared/api-contracts.ts'
import type {
  RateLimitStore,
  RateLimitVerdict,
} from '../src/services/rateLimitStore.ts'

// These suites simulate separate callers with X-Forwarded-For, which is
// the job a reverse proxy does in production. Since the trust boundary
// landed, that header is ignored unless the peer is a declared proxy —
// so the harness declares itself one.
process.env.TRUST_PROXY_LIST ??= 'trust-all'

// Dynamic so the env above is set before config.ts reads it.
const { config } = await import('../src/config.ts')
const { rateLimit } = await import('../src/middleware/rateLimit.ts')
const {
  InMemoryRateLimitStore,
  setRateLimitStore,
  getRateLimitStore,
  verdictFrom,
  MAX_RETAINED_HITS,
} = await import('../src/services/rateLimitStore.ts')

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

// ─── Test app ────────────────────────────────────────────────

let handlerCalls = 0
const app = express()
app.get('/catalogue', rateLimit('/catalogue'), (_req, res) => {
  handlerCalls += 1
  res.status(200).json({ ok: true })
})
app.post('/rfq/start', rateLimit('/rfq/start'), (_req, res) => {
  handlerCalls += 1
  res.status(200).json({ ok: true })
})
app.post('/rfq/verify', rateLimit('/rfq/verify'), (_req, res) => {
  handlerCalls += 1
  res.status(200).json({ ok: true })
})

const server = app.listen(0)
await new Promise<void>((resolve) => server.once('listening', () => resolve()))
const port = (server.address() as AddressInfo).port
const base = `http://127.0.0.1:${port}`

/** `ip` rides in X-Forwarded-For, which is how the middleware identifies callers. */
const call = async (path: string, ip: string, method = 'GET') => {
  const res = await fetch(base + path, { method, headers: { 'x-forwarded-for': ip } })
  const retryAfter = res.headers.get('retry-after')
  const body = (await res.json().catch(() => null)) as any
  return { status: res.status, retryAfter, body }
}

const reset = () => {
  setRateLimitStore(new InMemoryRateLimitStore())
  handlerCalls = 0
}

// ─── 1. Config ───────────────────────────────────────────────

console.log('\n1. per-route config')
assert.equal(config.rateLimit.routes['/rfq/start'].max, 5)
assert.equal(config.rateLimit.routes['/rfq/start'].windowMs, 15 * 60 * 1000)
assert.equal(config.rateLimit.routes['/rfq/verify'].max, 10)
assert.equal(config.rateLimit.routes['/rfq/verify'].windowMs, 15 * 60 * 1000)
assert.equal(config.rateLimit.routes['/catalogue'].max, 60)
assert.equal(config.rateLimit.routes['/catalogue'].windowMs, 60 * 1000)
check('5/15min start, 10/15min verify, 60/1min catalogue')

// ─── 2. Under the limit ──────────────────────────────────────

console.log('\n2. under the limit passes through')
reset()
for (let i = 1; i <= 5; i += 1) {
  const res = await call('/rfq/start', '1.1.1.1', 'POST')
  assert.equal(res.status, 200, `request ${i} should pass`)
  assert.equal(res.retryAfter, null, 'no Retry-After on a success')
}
assert.equal(handlerCalls, 5, 'all five reached the handler')
check('5 of 5 allowed on /rfq/start, handler ran each time')

// ─── 3. Over the limit ───────────────────────────────────────

console.log('\n3. the 6th request is rejected')
const blocked = await call('/rfq/start', '1.1.1.1', 'POST')
assert.equal(blocked.status, 429)
assert.equal(blocked.body.error, ErrorCodes.RATE_LIMIT_EXCEEDED)
assert.equal(typeof blocked.body.message, 'string')
assert.equal(handlerCalls, 5, 'the rejected request never reached the handler')
check('429 RATE_LIMIT_EXCEEDED, handler untouched')

assert.equal(typeof blocked.body.retryAfter, 'number')
assert.ok(blocked.body.retryAfter > 0, 'retryAfter is never 0')
assert.ok(blocked.body.retryAfter <= 15 * 60, 'retryAfter within the window')
assert.equal(
  blocked.retryAfter,
  String(blocked.body.retryAfter),
  'Retry-After header matches the body field'
)
check(`Retry-After header and body agree (${blocked.body.retryAfter}s)`)

// ─── 4. Different IPs are isolated ───────────────────────────

console.log('\n4. a different IP is unaffected')
const otherIp = await call('/rfq/start', '2.2.2.2', 'POST')
assert.equal(otherIp.status, 200, 'a second IP has its own budget')
assert.equal(handlerCalls, 6)
check('one IP being blocked does not block another')

// ─── 5. Different routes are isolated ────────────────────────

console.log('\n5. a different route is unaffected')
const otherRoute = await call('/catalogue', '1.1.1.1')
assert.equal(otherRoute.status, 200, 'same IP, different route, own budget')
check('exhausting /rfq/start does not block /catalogue for that IP')

// The verify route has its own, larger budget.
reset()
for (let i = 1; i <= 10; i += 1) {
  assert.equal((await call('/rfq/verify', '3.3.3.3', 'POST')).status, 200, `verify ${i}`)
}
assert.equal((await call('/rfq/verify', '3.3.3.3', 'POST')).status, 429, 'verify 11 blocked')
check('/rfq/verify allows 10 then blocks the 11th')

// ─── 6. The window slides ────────────────────────────────────

console.log('\n6. the window slides rather than resetting')
const store = new InMemoryRateLimitStore()
setRateLimitStore(store)
const WINDOW = 15 * 60 * 1000
const t0 = new Date('2026-09-17T10:00:00Z')
const at = (ms: number) => new Date(t0.getTime() + ms)
const hit = (now: Date) =>
  store.hit({ key: 'ip:9.9.9.9:/rfq/start', limit: 5, windowMs: WINDOW, now })

for (let i = 0; i < 5; i += 1) {
  const v = await hit(at(i * 1000))
  assert.equal(v.allowed, true, `hit ${i + 1} allowed`)
}
const sixth = await hit(at(5000))
assert.equal(sixth.allowed, false, 'the 6th inside the window is blocked')
check('5 allowed, 6th blocked inside the window')

// A rejected request is NOT recorded, so hammering cannot deepen the
// hole — retryAfter stays a promise rather than a moving target.
assert.equal(sixth.count, 5, 'the rejected 6th was not added to the history')
const seventh = await hit(at(6000))
assert.equal(seventh.count, 5, 'still 5 — rejected requests never accumulate')
assert.equal(
  seventh.retryAfterMs,
  await hit(at(6000)).then((v) => v.retryAfterMs),
  'retryAfter does not grow when a blocked caller retries'
)
check('rejected requests are not recorded, so retryAfter cannot drift')

// Still blocked just before the oldest hit ages out.
const justBefore = await hit(at(WINDOW - 1))
assert.equal(justBefore.allowed, false, 'still blocked one ms before expiry')
check('still blocked one millisecond before the oldest hit expires')

// Once the first hit falls out of the window, capacity returns — this is
// what makes it sliding: no boundary where the whole budget resets.
const afterSlide = await hit(at(WINDOW + 1500))
assert.equal(afterSlide.allowed, true, 'capacity returns as old hits age out')
check('capacity returns gradually as individual hits age out')

// A full window of silence clears it entirely.
const afterQuiet = await hit(at(WINDOW * 3))
assert.equal(afterQuiet.allowed, true)
assert.equal(afterQuiet.count, 1, 'history fully drained after a quiet window')
check('a full quiet window drains the history')

// ─── 7. retryAfter maths ─────────────────────────────────────

console.log('\n7. retryAfter points at the moment capacity returns')
// History of 3 served hits, limit 2 → over by 2, so capacity returns when
// hits[1] ages out (index = kept.length - limit = 1), not hits[0].
const v = verdictFrom([0, 1000, 2000], 2, 10_000, 2000)
assert.equal(v.allowed, false)
assert.equal(v.count, 3)
assert.equal(v.retryAfterMs, 9000, 'kept[1] + window - now = 1000 + 10000 - 2000')
check('retryAfter is computed from the deciding hit, not the oldest or newest')

// One served hit against a limit of 2 → this request is the second, allowed.
const under = verdictFrom([0], 2, 10_000, 1000)
assert.deepEqual(under, { allowed: true, count: 2, retryAfterMs: 0 })
check('a request that fills the last slot is allowed, with no retryAfter')

// A history already at the limit blocks the next one.
const atLimit = verdictFrom([0, 1000], 2, 10_000, 1000)
assert.equal(atLimit.allowed, false, 'limit reached blocks the next request')
check('a history already at the limit rejects the next request')

// ─── 8. Retention cap ────────────────────────────────────────

console.log('\n8. retained history is bounded')
// With rejected requests unrecorded, history normally tops out at the
// limit itself. The cap only bites if a limit ever exceeds it, so this
// drives a deliberately oversized limit to prove the bound holds.
const oversized = MAX_RETAINED_HITS + 300
const capStore = new InMemoryRateLimitStore()
for (let i = 0; i < MAX_RETAINED_HITS + 60; i += 1) {
  await capStore.hit({ key: 'k', limit: oversized, windowMs: WINDOW, now: at(i) })
}
const capped = await capStore.hit({ key: 'k', limit: oversized, windowMs: WINDOW, now: at(9999) })
assert.ok(
  capped.count <= MAX_RETAINED_HITS + 1,
  `history bounded at ${MAX_RETAINED_HITS}, saw ${capped.count}`
)
check(`retained history stays bounded at ${MAX_RETAINED_HITS} entries`)

// The invariant that makes the cap safe: clipping must never be reachable
// by a real configured route, or the limiter would silently under-count.
const largestConfigured = Math.max(
  ...Object.values(config.rateLimit.routes).map((r) => r.max)
)
assert.ok(
  MAX_RETAINED_HITS > largestConfigured,
  `cap ${MAX_RETAINED_HITS} must exceed the largest configured limit ${largestConfigured}`
)
check(`cap (${MAX_RETAINED_HITS}) exceeds the largest configured limit (${largestConfigured})`)

// ─── 9. Fail-open ────────────────────────────────────────────

console.log('\n9. a store failure fails open')
handlerCalls = 0
const brokenStore: RateLimitStore = {
  async hit(): Promise<RateLimitVerdict> {
    throw new Error('mongo unavailable')
  },
  async reset() {
    throw new Error('mongo unavailable')
  },
}
setRateLimitStore(brokenStore)

const failOpen = await call('/rfq/start', '4.4.4.4', 'POST')
assert.equal(failOpen.status, 200, 'request allowed despite the store being down')
assert.equal(handlerCalls, 1, 'handler ran')
check('a store outage lets the request through rather than 500ing the buyer')

// Repeatedly, not just once — a down store must not degrade into a block.
for (let i = 0; i < 10; i += 1) {
  assert.equal((await call('/rfq/start', '4.4.4.4', 'POST')).status, 200)
}
assert.equal(handlerCalls, 11)
check('stays open while the store is down, never flipping to 429')

setRateLimitStore(new InMemoryRateLimitStore())
assert.ok(getRateLimitStore() instanceof InMemoryRateLimitStore, 'store restored')

server.close()
console.log(`\nAll ${passed} checks passed.\n`)
