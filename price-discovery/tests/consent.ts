// Consent audit trail — gap #6. Run: npm run test:consent
//
// Drives the real /rfq/start controller through a real Express app. The
// lead sink is swapped for a recorder, so what WOULD be persisted is
// asserted without a live Mongo — the write path itself is unchanged.
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import type { Request } from 'express'
import express from 'express'
import { ErrorCodes } from '../shared/api-contracts.ts'
// Type-only: erased at compile time, so it does not pull the module in
// before the env below is set.
import type {
  LeadUpsertOp,
  ConsentIpAuditRecord,
} from '../src/services/leadService.ts'

// These suites simulate separate callers with X-Forwarded-For, which is
// the job a reverse proxy does in production. Since the trust boundary
// landed, that header is ignored unless the peer is a declared proxy —
// so the harness declares itself one.
process.env.TRUST_PROXY_LIST ??= 'trust-all'
process.env.MAIL_TRANSPORT ??= 'stub'

const { startRfq } = await import('../src/controllers/rfqController.ts')
const {
  setLeadUpsertExecutor,
  resetLeadUpsertExecutor,
  setConsentIpAuditWriter,
  resetConsentIpAuditWriter,
} = await import('../src/services/leadService.ts')
const { CONSENT_VERSION, buildConsentAudit } = await import(
  '../src/services/consentAudit.ts'
)
const { InMemoryRateLimitStore, setRateLimitStore } = await import(
  '../src/services/rateLimitStore.ts'
)

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

// ─── Test app + recording lead sink ──────────────────────────

// Captures the upsert each request would send. The seam sits below the
// duplicate-key retry, so what is asserted here is the real composed
// operation, not a stand-in for it.
let writes: LeadUpsertOp[] = []
let ipAudits: ConsentIpAuditRecord[] = []
let failNextWith: unknown = null
let failIpAuditWith: unknown = null
setLeadUpsertExecutor(async (op) => {
  if (failNextWith !== null) {
    const err = failNextWith
    failNextWith = null
    throw err
  }
  writes.push(op)
})
// The raw IP lives in its own TTL-swept collection, not on the lead.
setConsentIpAuditWriter(async (record) => {
  if (failIpAuditWith !== null) {
    const err = failIpAuditWith
    failIpAuditWith = null
    throw err
  }
  ipAudits.push(record)
})

/** Consent fields as they would land on the lead document. */
const consentOf = (op: LeadUpsertOp) => ({
  consentGiven: op.update.$set.consentGiven,
  consentedAt: op.update.$set.consentedAt as Date,
  consentUserAgent: op.update.$set.consentUserAgent,
  consentVersion: op.update.$set.consentVersion,
})

const app = express()
app.use(express.json())
app.post('/rfq/start', startRfq)

const server = app.listen(0)
await new Promise<void>((resolve) => server.once('listening', () => resolve()))
const port = (server.address() as AddressInfo).port
const base = `http://127.0.0.1:${port}`

const validBody = (overrides: Record<string, unknown> = {}) => ({
  lines: [{ itemCode: 'ADH-3M-9448', qty: 40 }],
  contact: {
    companyName: 'Acme Industries Pvt Ltd',
    email: 'procurement@acme.co.in',
    mobile: '+91 98765 43210',
    industry: 'Manufacturing',
  },
  deliveryState: 'Karnataka',
  deliveryPincode: '560068',
  captchaToken: 'stub',
  consent: true,
  idempotencyKey: 'consent-test',
  ...overrides,
})

const post = async (body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(base + '/rfq/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as any }
}

const reset = () => {
  writes = []
  ipAudits = []
  failNextWith = null
  failIpAuditWith = null
  // The controller also enforces a per-EMAIL limit (3/hour). These tests
  // reuse one email deliberately — a returning buyer is the point of §7 —
  // so the limiter is reset per section to keep sections independent.
  setRateLimitStore(new InMemoryRateLimitStore())
}

// ─── 1. Consent missing ──────────────────────────────────────

console.log('\n1. consent missing is rejected')
reset()
const { consent: _omitted, ...withoutConsent } = validBody()
const missing = await post(withoutConsent)
assert.equal(missing.status, 400)
assert.equal(missing.body.error, ErrorCodes.CONSENT_REQUIRED)
assert.equal(writes.length, 0, 'no lead row written for a request we may not act on')
check('400 CONSENT_REQUIRED, no lead write')

// ─── 2. Consent false ────────────────────────────────────────

console.log('\n2. consent false is rejected')
reset()
const explicitFalse = await post(validBody({ consent: false }))
assert.equal(explicitFalse.status, 400)
assert.equal(explicitFalse.body.error, ErrorCodes.CONSENT_REQUIRED)
assert.equal(writes.length, 0, 'no lead write')
check('400 CONSENT_REQUIRED, no lead write')

// Truthy-but-not-true must not slip through a loose check.
reset()
const truthy = await post(validBody({ consent: 'yes' }))
assert.equal(truthy.status, 400, '"yes" is not consent')
assert.equal(truthy.body.error, ErrorCodes.CONSENT_REQUIRED)
assert.equal(writes.length, 0)
check('a truthy non-true value is still rejected')

// ─── 3. Consent true → audit populated ───────────────────────

console.log('\n3. consent true is accepted and fully audited')
reset()
const before = Date.now()
const ok = await post(validBody(), {
  'x-forwarded-for': '203.0.113.7, 10.0.0.1',
  'user-agent': 'TradeNXT-Test/1.0',
})
const after = Date.now()

assert.equal(ok.status, 200, 'accepted')
assert.equal(writes.length, 1, 'exactly one lead write')
check('200, one lead write')

const audit = consentOf(writes[0])
assert.equal(audit.consentGiven, true)
assert.equal(audit.consentVersion, CONSENT_VERSION)
assert.equal(audit.consentVersion, 'v1-2026-01', 'version constant is the agreed value')
check(`consentGiven true, consentVersion ${CONSENT_VERSION}`)

assert.equal(ipAudits.length, 1, 'one raw-IP audit row alongside the lead')
assert.equal(
  ipAudits[0].consentIp,
  '203.0.113.7',
  'IP is the first X-Forwarded-For entry, same as the rate limiter sees'
)
assert.equal(ipAudits[0].leadEmail, 'procurement@acme.co.in', 'points at the lead')
assert.equal(
  ipAudits[0].consentedAt.getTime(),
  audit.consentedAt.getTime(),
  'same instant as the lead consent, so the two rows line up'
)
check('consentIp is on consentIpAudit, matching the request source')

// And NOT on the lead, which is the whole point of the split.
assert.ok(
  !('consentIp' in writes[0].update.$set),
  'raw IP must not be written to the lead — it would outlive its TTL there'
)
assert.ok(!('consentIp' in writes[0].update.$setOnInsert))
check('raw IP is absent from the lead document')

assert.equal(audit.consentUserAgent, 'TradeNXT-Test/1.0')
check('consentUserAgent matches the sent header')

assert.ok(audit.consentedAt instanceof Date, 'consentedAt is a Date')
assert.ok(
  audit.consentedAt.getTime() >= before && audit.consentedAt.getTime() <= after,
  'consentedAt is server time from this request'
)
check('consentedAt is server-set within the request window')

// Four fields on the lead, the fifth on consentIpAudit — together a
// shape-complete record.
for (const field of [
  'consentGiven',
  'consentedAt',
  'consentUserAgent',
  'consentVersion',
] as const) {
  assert.ok(field in audit, `${field} present`)
  assert.notEqual(audit[field], undefined, `${field} is not undefined`)
}
assert.notEqual(ipAudits[0].consentIp, undefined)
check('four audit fields on the lead, the raw IP on consentIpAudit')

// ─── 4. Missing User-Agent ───────────────────────────────────

console.log('\n4. a missing User-Agent audits as empty string')
// Asserted against the builder directly: fetch always attaches a
// user-agent, so a genuinely absent header cannot be produced over HTTP.
const noUa = buildConsentAudit({
  headers: { 'x-forwarded-for': '198.51.100.4' },
  socket: { remoteAddress: '127.0.0.1' },
} as unknown as Request)
assert.equal(noUa.consentUserAgent, '', 'absent UA becomes empty string, not undefined')
assert.equal(noUa.consentIp, '198.51.100.4')
assert.equal(noUa.consentGiven, true)
check('absent User-Agent audits as "" rather than undefined')

// And an unidentifiable caller still produces a complete row.
const noIp = buildConsentAudit({
  headers: {},
  socket: {},
} as unknown as Request)
assert.equal(noIp.consentIp, 'unknown', 'no IP source falls back rather than throwing')
assert.equal(noIp.consentUserAgent, '')
check('an unidentifiable caller still yields a shape-complete record')

// ─── 5. Injected clock ───────────────────────────────────────

console.log('\n5. consentedAt is server time, never client-supplied')
const fixed = new Date('2026-09-17T12:00:00Z')
const stamped = buildConsentAudit(
  { headers: { 'user-agent': 'x' }, socket: { remoteAddress: '1.2.3.4' } } as unknown as Request,
  fixed
)
assert.equal(stamped.consentedAt.toISOString(), fixed.toISOString())
check('consentedAt comes from the server clock')

// ─── 6. Duplicate-key retry (B1) ─────────────────────────────

console.log('\n6. a duplicate-key collision retries and still audits fully')
reset()
// Two first-time submissions from the same email race: both upserts try
// to insert, one loses against the unique index on email. The executor
// seam sits BELOW the retry, so this exercises the real retry loop rather
// than a stand-in for it.
failNextWith = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 })

const afterRetry = await post(validBody(), {
  'x-forwarded-for': '203.0.113.9',
  'user-agent': 'Retry-UA/2.0',
})

assert.equal(afterRetry.status, 200, 'the buyer never sees the collision')
assert.equal(writes.length, 1, 'the retry wrote exactly once — not zero, not twice')
check('duplicate key on first attempt, retry succeeds, request still 200')

const retried = consentOf(writes[0])
assert.equal(retried.consentGiven, true)
assert.equal(ipAudits.length, 1, 'the raw-IP row was written once')
assert.equal(ipAudits[0].consentIp, '203.0.113.9', 'IP survived the retry')
assert.equal(retried.consentUserAgent, 'Retry-UA/2.0', 'UA survived the retry')
assert.equal(retried.consentVersion, CONSENT_VERSION)
assert.ok(retried.consentedAt instanceof Date)
check('all five audit fields populated correctly on the retried write')

// A non-duplicate error is NOT retried — consent is a correctness gate,
// so a failed lead write must fail the request rather than be swallowed.
reset()
failNextWith = Object.assign(new Error('connection lost'), { code: 89 })
// Raw fetch: this reaches Express's default error handler, which answers
// with an HTML page rather than JSON. The status is the assertion.
const hardFail = await fetch(base + '/rfq/start', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(validBody()),
})
await hardFail.text()
assert.equal(hardFail.status, 500, 'a real write failure fails the request')
assert.equal(writes.length, 0, 'nothing was written')
check('a non-duplicate write error fails the request, no fail-open')

// ─── 7. Returning buyer overwrites consent (B2) ──────────────

console.log('\n7. a returning buyer overwrites the earlier consent audit')
reset()

const first = await post(validBody(), {
  'x-forwarded-for': '198.51.100.10',
  'user-agent': 'First-Browser/1.0',
})
assert.equal(first.status, 200)

// Same buyer, later, from a different machine.
await new Promise((r) => setTimeout(r, 5))
const second = await post(validBody(), {
  'x-forwarded-for': '203.0.113.200',
  'user-agent': 'Second-Browser/9.9',
})
assert.equal(second.status, 200)
assert.equal(writes.length, 2, 'two submissions, two upserts')

const one = consentOf(writes[0])
const two = consentOf(writes[1])
assert.equal(ipAudits.length, 2, 'one raw-IP row per submission — these accumulate')
assert.equal(ipAudits[0].consentIp, '198.51.100.10')
assert.equal(ipAudits[1].consentIp, '203.0.113.200', 'second submission, new IP')
assert.equal(two.consentUserAgent, 'Second-Browser/9.9', 'and the new UA')
assert.ok(
  two.consentedAt.getTime() > one.consentedAt.getTime(),
  'and a later timestamp'
)
check('the second submission carries fresh IP, UA and timestamp')

// THE REGRESSION GUARD. The consent fields must live in $set. In
// $setOnInsert they would be written once, at the buyer's first-ever
// submission, and every later consent would be silently discarded —
// which is precisely the bug task 5 fixed.
const CONSENT_FIELDS = [
  'consentGiven',
  'consentedAt',
  'consentUserAgent',
  'consentVersion',
] as const

for (const field of CONSENT_FIELDS) {
  assert.ok(
    field in writes[1].update.$set,
    `${field} must be in $set so a returning buyer's consent is refreshed`
  )
  assert.ok(
    !(field in writes[1].update.$setOnInsert),
    `${field} must NOT be in $setOnInsert — that freezes consent at first submission`
  )
}
check('all four lead consent fields are in $set and none in $setOnInsert')

// $setOnInsert still owns the genuinely immutable fields.
assert.ok('firstSeenAt' in writes[1].update.$setOnInsert, 'firstSeenAt stays insert-only')
assert.ok('_id' in writes[1].update.$setOnInsert, '_id stays insert-only')
assert.ok(!('firstSeenAt' in writes[1].update.$set), 'firstSeenAt is never overwritten')
check('immutable fields remain in $setOnInsert')

// ─── 8. The raw-IP audit does not fail open ──────────────────

console.log('\n8. a failing raw-IP audit fails the request')
reset()
failIpAuditWith = new Error('consentIpAudit unavailable')

const auditFailed = await fetch(base + '/rfq/start', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(validBody()),
})
await auditFailed.text()

assert.equal(auditFailed.status, 500, 'the request fails rather than proceeding')
assert.equal(writes.length, 1, 'the lead write had already succeeded')
assert.equal(ipAudits.length, 0, 'no raw-IP row was recorded')
check('a throwing raw-IP writer fails the request — no fail-open')

// Consent evidence is a correctness gate, so the OTP must not have gone
// out: the buyer retries and gets a complete record rather than an
// enquiry whose consent we half-recorded.
reset()
const bothOk = await post(validBody(), { 'x-forwarded-for': '203.0.113.55' })
assert.equal(bothOk.status, 200)
assert.equal(writes.length, 1, 'lead written')
assert.equal(ipAudits.length, 1, 'raw IP written')
assert.equal(ipAudits[0].consentIp, '203.0.113.55')
check('the working path writes both rows, lead first then raw IP')

resetLeadUpsertExecutor()
resetConsentIpAuditWriter()
server.close()
console.log(`\nAll ${passed} checks passed.\n`)
