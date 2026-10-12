// Idempotency middleware — gap #2. Run with: npm run test:idempotency
//
// Drives the real middleware through a real Express app on an ephemeral
// port, so the res.json / 'finish' capture path is exercised as it runs
// in production rather than against a hand-rolled fake response.
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { ErrorCodes } from '../shared/api-contracts.ts'
import {
  idempotencyGuard,
  optionalIdempotencyGuard,
  hashRequestBody,
} from '../src/middleware/idempotency.ts'
import {
  InMemoryIdempotencyStore,
  setIdempotencyStore,
  getIdempotencyStore,
} from '../src/services/idempotencyStore.ts'

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

// ─── Test app ────────────────────────────────────────────────

let handlerCalls = 0
/** Resolves the in-flight handler; set per test that needs to stall one. */
let gate: (() => void) | null = null

const app = express()
app.use(express.json())

app.post('/start', idempotencyGuard, async (req, res) => {
  handlerCalls += 1
  if (gate) {
    await new Promise<void>((resolve) => {
      gate = resolve
    })
  }
  res.status(200).json({ rfqId: `rfq-${handlerCalls}`, echo: req.body.marker ?? null })
})

app.post('/fails', idempotencyGuard, (_req, res) => {
  handlerCalls += 1
  res.status(400).json({ error: ErrorCodes.INVALID_PAYLOAD, message: 'nope' })
})

app.post('/created', idempotencyGuard, (_req, res) => {
  handlerCalls += 1
  res.status(201).json({ made: true })
})

app.post('/verify', optionalIdempotencyGuard, (_req, res) => {
  handlerCalls += 1
  res.status(200).json({ status: 'sent', calls: handlerCalls })
})

const server = app.listen(0)
await new Promise<void>((resolve) => server.once('listening', () => resolve()))
const port = (server.address() as AddressInfo).port
const base = `http://127.0.0.1:${port}`

const post = async (path: string, body: unknown) => {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as any }
}

const reset = () => {
  setIdempotencyStore(new InMemoryIdempotencyStore())
  handlerCalls = 0
  gate = null
}

// ─── 1. New key → handler runs, response cached ──────────────

console.log('\n1. a new key runs the handler and caches the 2xx response')
reset()

const first = await post('/start', { idempotencyKey: 'k1', marker: 'a' })
assert.equal(first.status, 200)
assert.equal(first.body.rfqId, 'rfq-1')
assert.equal(handlerCalls, 1)
check('handler ran and answered 200')

const record = await getIdempotencyStore().getByKey('k1')
assert.ok(record, 'record stored')
assert.equal(record!.method, 'POST')
assert.equal(record!.path, '/start')
assert.equal(record!.response?.status, 200)
assert.deepEqual(record!.response?.body, { rfqId: 'rfq-1', echo: 'a' })
assert.equal(
  record!.expiresAt.getTime() - record!.createdAt.getTime(),
  24 * 60 * 60 * 1000,
  '24h retention'
)
check('record holds method, path, response and a 24h expiry')

// ─── 2. Same key + same body → cached replay ─────────────────

console.log('\n2. same key and body replays the cached response')
const replay = await post('/start', { idempotencyKey: 'k1', marker: 'a' })
assert.equal(replay.status, 200)
assert.deepEqual(replay.body, first.body, 'byte-identical answer')
assert.equal(handlerCalls, 1, 'handler did NOT run a second time')
check('replayed the original response without re-running the handler')

// Key order in the JSON must not matter.
const reordered = await fetch(base + '/start', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{"marker":"a","idempotencyKey":"k1"}',
})
assert.equal(reordered.status, 200)
assert.equal(handlerCalls, 1)
check('body key order does not change the hash')

// ─── 3. Same key + different body → 409 KEY_CONFLICT ─────────

console.log('\n3. same key with a different body is a conflict')
const conflict = await post('/start', { idempotencyKey: 'k1', marker: 'DIFFERENT' })
assert.equal(conflict.status, 409)
assert.equal(conflict.body.error, ErrorCodes.IDEMPOTENCY_KEY_CONFLICT)
assert.equal(handlerCalls, 1, 'handler not run for a conflicting body')
check('409 IDEMPOTENCY_KEY_CONFLICT, handler untouched')

// ─── 4. In flight → 409 REQUEST_IN_PROGRESS ──────────────────

console.log('\n4. a second request while the first is still running')
reset()
gate = () => {}

const inflight = post('/start', { idempotencyKey: 'k2', marker: 'b' })
// Wait until the handler has actually parked on the gate.
while (handlerCalls === 0) await new Promise((r) => setTimeout(r, 5))

const duringFlight = await post('/start', { idempotencyKey: 'k2', marker: 'b' })
assert.equal(duringFlight.status, 409)
assert.equal(duringFlight.body.error, ErrorCodes.IDEMPOTENCY_REQUEST_IN_PROGRESS)
assert.equal(handlerCalls, 1, 'the duplicate did not start a second handler')
check('409 IDEMPOTENCY_REQUEST_IN_PROGRESS while the first is in flight')

gate!()
const settled = await inflight
assert.equal(settled.status, 200)

// Once it finishes, the same key replays normally.
const afterFlight = await post('/start', { idempotencyKey: 'k2', marker: 'b' })
assert.equal(afterFlight.status, 200)
assert.deepEqual(afterFlight.body, settled.body)
assert.equal(handlerCalls, 1)
check('once finished, that key replays the completed response')

// ─── 5. Non-2xx is not cached ────────────────────────────────

console.log('\n5. a failed response is not cached')
reset()

const failed = await post('/fails', { idempotencyKey: 'k3', marker: 'c' })
assert.equal(failed.status, 400)
assert.equal(handlerCalls, 1)
assert.equal(
  await getIdempotencyStore().getByKey('k3'),
  null,
  'reservation released, nothing cached'
)
check('400 left no record behind')

const retried = await post('/fails', { idempotencyKey: 'k3', marker: 'c' })
assert.equal(retried.status, 400)
assert.equal(handlerCalls, 2, 'same key is retryable after a failure')
check('the same key can be retried after a non-2xx')

// A 201 is a 2xx and IS cached, with its status preserved.
const created = await post('/created', { idempotencyKey: 'k4' })
assert.equal(created.status, 201)
const createdAgain = await post('/created', { idempotencyKey: 'k4' })
assert.equal(createdAgain.status, 201, 'cached status replayed, not flattened to 200')
assert.deepEqual(createdAgain.body, { made: true })
check('201 is cached and replayed with its own status')

// ─── 6. Missing key ──────────────────────────────────────────

console.log('\n6. a missing key: required on /start, optional on /verify')
reset()

const noKey = await post('/start', { marker: 'd' })
assert.equal(noKey.status, 400)
assert.equal(noKey.body.error, ErrorCodes.INVALID_PAYLOAD)
check('/start without a key is a 400')

const verifyNoKey = await post('/verify', { rfqId: 'r1', code: '123456' })
assert.equal(verifyNoKey.status, 200, 'current frontend must keep working')
const verifyNoKeyAgain = await post('/verify', { rfqId: 'r1', code: '123456' })
assert.equal(verifyNoKeyAgain.status, 200)
assert.equal(handlerCalls, 2, 'no key means no deduplication')
check('/verify without a key passes through undeduplicated')

const verifyKeyed = await post('/verify', { idempotencyKey: 'k5', rfqId: 'r1', code: '1' })
const verifyKeyedAgain = await post('/verify', { idempotencyKey: 'k5', rfqId: 'r1', code: '1' })
assert.deepEqual(verifyKeyedAgain.body, verifyKeyed.body)
assert.equal(handlerCalls, 3, '/verify with a key IS deduplicated')
check('/verify with a key is deduplicated')

// ─── 7. Expiry and the read side ─────────────────────────────

console.log('\n7. expiry, and the read methods the admin panel needs')
reset()

await post('/start', { idempotencyKey: 'k6', marker: 'e' })
await post('/created', { idempotencyKey: 'k7' })

const listed = await getIdempotencyStore().list()
assert.equal(listed.length, 2)
assert.ok(listed[0].createdAt >= listed[1].createdAt, 'newest first')
assert.deepEqual(
  listed.map((r) => r.key).sort(),
  ['k6', 'k7'],
  'both keys visible to the admin read side'
)
check('list() returns stored records, newest first')

const store = getIdempotencyStore()
// Age both records past their expiry, in the store itself — the clock is
// not injectable here the way the mail queue's is.
const raw = store as unknown as { records: Map<string, { expiresAt: Date }> }
const expire = (key: string) => {
  raw.records.get(key)!.expiresAt = new Date(Date.now() - 1000)
}

expire('k6')
assert.equal(await store.purgeExpired(), 1, 'purgeExpired drops the expired record')
assert.equal(await store.getByKey('k6'), null, 'and it is gone')
assert.equal((await store.list()).length, 1, 'the live record survives the purge')
check('purgeExpired drops expired records and leaves live ones')

// Reads are lazy too: an expired record is absent before any purge runs,
// which is what keeps the in-memory store honest between sweeps.
expire('k7')
assert.equal(await store.getByKey('k7'), null, 'expired record reads as absent')
assert.equal((await store.list()).length, 0, 'list() hides it too')
check('an expired record reads as absent without waiting for a purge')

// A key whose record expired can be used again.
const reused = await post('/start', { idempotencyKey: 'k6', marker: 'FRESH' })
assert.equal(reused.status, 200)
assert.equal(reused.body.echo, 'FRESH', 'not the pre-expiry answer')
check('a key is reusable once its record has expired')

// ─── 8. Hash helper + a broken store fails closed ────────────

console.log('\n8. hashing, and a broken store failing closed')
assert.equal(
  hashRequestBody({ a: 1, b: [2, { c: 3 }] }),
  hashRequestBody({ b: [2, { c: 3 }], a: 1 }),
  'key order ignored'
)
assert.notEqual(
  hashRequestBody({ a: 1 }),
  hashRequestBody({ a: 2 }),
  'different values hash differently'
)
assert.equal(
  hashRequestBody({ a: 1, idempotencyKey: 'x' }),
  hashRequestBody({ a: 1, idempotencyKey: 'y' }),
  'the key itself is excluded from the hash'
)
assert.notEqual(
  hashRequestBody({ a: [1, 2] }),
  hashRequestBody({ a: [2, 1] }),
  'array order is significant'
)
check('hashRequestBody canonicalizes as intended')

// This used to assert the scaffold's throwing MongoIdempotencyStore stub
// failed loudly. The stub is gone — Package A shipped the real one in
// src/db/stores/mongoIdempotencyStore.ts — but the property it protected
// still matters, and matters more now that a real store can fail at
// runtime: if the store breaks, requests must FAIL rather than sail
// through undeduplicated. A store that quietly answers "no record" does
// not degrade idempotency, it removes it, and every retry becomes a
// second OTP.
reset()
setIdempotencyStore({
  async reserve() {
    throw new Error('store unavailable')
  },
  async complete() {
    throw new Error('store unavailable')
  },
  async release() {
    throw new Error('store unavailable')
  },
  async getByKey() {
    throw new Error('store unavailable')
  },
  async list() {
    throw new Error('store unavailable')
  },
  async purgeExpired() {
    throw new Error('store unavailable')
  },
})

// Raw fetch, not the JSON helper: the error goes to Express's default
// handler, which answers with an HTML error page rather than JSON. The
// status is what matters here.
const broken = await fetch(base + '/start', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ idempotencyKey: 'k8', marker: 'z' }),
})
assert.equal(broken.status, 500, 'a broken store 500s instead of passing through')
await broken.text()
assert.equal(handlerCalls, 0, 'the handler never ran — no second OTP')
check('a failing store fails closed rather than dropping idempotency')

// Restore a working store so nothing after this inherits the broken one.
reset()

server.close()
console.log(`\nAll ${passed} checks passed.\n`)
