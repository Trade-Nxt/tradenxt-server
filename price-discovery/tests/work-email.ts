// Work-email validation — task 7. Run: npm run test:work-email
//
// Unit-checks the classifier, then drives the real /rfq/start controller
// to confirm a refused address causes no side effect anywhere.
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { ErrorCodes } from '../shared/api-contracts.ts'
import type { LeadUpsertOp } from '../src/services/leadService.ts'

process.env.MAIL_TRANSPORT ??= 'stub'

const { classify, WORK_EMAIL_REQUIRED_MESSAGE } = await import(
  '../src/services/workEmailValidator.ts'
)
const { startRfq } = await import('../src/controllers/rfqController.ts')
const {
  setLeadUpsertExecutor,
  resetLeadUpsertExecutor,
  setConsentIpAuditWriter,
  resetConsentIpAuditWriter,
} = await import('../src/services/leadService.ts')
const { InMemoryRateLimitStore, setRateLimitStore } = await import(
  '../src/services/rateLimitStore.ts'
)

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

// ─── 1. Classifier ───────────────────────────────────────────

console.log('\n1. classify() sorts addresses into four buckets')

for (const email of [
  'procurement@acme.com',
  'buyer@acme.co.in',
  'p@tata-steel.co.in',
  'ops@some-tiny-shop.biz',
]) {
  assert.equal(classify(email), 'work', `${email} is a work address`)
}
check('custom domains classify as work')

for (const email of [
  'someone@gmail.com',
  'someone@yahoo.co.in',
  'someone@YAHOO.CO.IN',
  'someone@hotmail.com',
  'someone@outlook.com',
  'someone@icloud.com',
  'someone@rediffmail.com',
]) {
  assert.equal(classify(email), 'consumer', `${email} is a consumer address`)
}
check('consumer providers classify as consumer, case-insensitively')

// Nildari Sir's call: block personal Zoho. Businesses using Zoho for mail
// hosting have their own domain, so they are unaffected by this.
assert.equal(classify('someone@zoho.com'), 'consumer', 'zoho.com is personal')
assert.equal(classify('someone@zohomail.com'), 'consumer')
assert.equal(
  classify('procurement@acme.com'),
  'work',
  'a business hosting mail on Zoho still uses its own domain'
)
check('zoho.com blocked as consumer; Zoho-hosted business domains unaffected')

for (const email of [
  'someone@mailinator.com',
  'someone@anything.mailinator.com',
  'someone@yopmail.com',
  'someone@guerrillamail.com',
  'someone@temp-mail.org',
]) {
  assert.equal(classify(email), 'disposable', `${email} is disposable`)
}
check('throwaway providers classify as disposable, including subdomains')

for (const email of ['', 'no-at-sign', 'a b@c.com', '@acme.com', 'a@localhost', 'a@com']) {
  assert.equal(classify(email), 'invalid', `${JSON.stringify(email)} is invalid`)
}
check('malformed addresses classify as invalid, not as work')

// The distinction that matters most: a bad shape must never be reported
// as a domain-policy problem, or the buyer is told to change their email
// provider when they actually made a typo.
assert.notEqual(classify('a b@c.com'), 'consumer')
assert.notEqual(classify('a b@c.com'), 'disposable')
check('an invalid address is never mistaken for a policy rejection')

// ─── 2. Through the controller ───────────────────────────────

console.log('\n2. /rfq/start enforces it before any side effect')

let leadWrites: LeadUpsertOp[] = []
let ipAudits = 0
setLeadUpsertExecutor(async (op) => {
  leadWrites.push(op)
})
setConsentIpAuditWriter(async () => {
  ipAudits += 1
})

const app = express()
app.use(express.json())
app.post('/rfq/start', startRfq)

const server = app.listen(0)
await new Promise<void>((resolve) => server.once('listening', () => resolve()))
const port = (server.address() as AddressInfo).port
const base = `http://127.0.0.1:${port}`

const body = (email: string) => ({
  lines: [{ itemCode: 'ADH-3M-9448', qty: 40 }],
  contact: {
    companyName: 'Acme Industries Pvt Ltd',
    email,
    mobile: '+91 98765 43210',
    industry: 'Manufacturing',
  },
  deliveryState: 'Karnataka',
  deliveryPincode: '560068',
  captchaToken: 'stub',
  consent: true,
  idempotencyKey: 'work-email-test',
})

const post = async (email: string) => {
  const res = await fetch(base + '/rfq/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body(email)),
  })
  return { status: res.status, body: (await res.json()) as any }
}

const reset = () => {
  leadWrites = []
  ipAudits = 0
  setRateLimitStore(new InMemoryRateLimitStore())
}

reset()
const gmail = await post('someone@gmail.com')
assert.equal(gmail.status, 400)
assert.equal(gmail.body.error, ErrorCodes.WORK_EMAIL_REQUIRED)
assert.equal(gmail.body.message, WORK_EMAIL_REQUIRED_MESSAGE)
assert.equal(leadWrites.length, 0, 'no lead row')
assert.equal(ipAudits, 0, 'no consent IP row')
check('gmail.com → 400 WORK_EMAIL_REQUIRED, no writes')

reset()
const yahoo = await post('someone@yahoo.co.in')
assert.equal(yahoo.status, 400)
assert.equal(yahoo.body.error, ErrorCodes.WORK_EMAIL_REQUIRED)
check('yahoo.co.in → 400 WORK_EMAIL_REQUIRED')

reset()
const mailinator = await post('someone@mailinator.com')
assert.equal(mailinator.status, 400)
assert.equal(mailinator.body.error, ErrorCodes.WORK_EMAIL_REQUIRED)
assert.equal(leadWrites.length, 0)
check('mailinator.com → 400 WORK_EMAIL_REQUIRED, no writes')

reset()
const zoho = await post('someone@zoho.com')
assert.equal(zoho.status, 400)
assert.equal(zoho.body.error, ErrorCodes.WORK_EMAIL_REQUIRED)
check('zoho.com → 400 WORK_EMAIL_REQUIRED')

// The one that is easiest to get wrong: malformed must be INVALID_EMAIL,
// not a domain-policy rejection.
for (const bad of ['a b@c.com', 'no-at-sign', '@acme.com']) {
  reset()
  const res = await post(bad)
  assert.equal(res.status, 400, `${bad} rejected`)
  assert.equal(
    res.body.error,
    ErrorCodes.INVALID_EMAIL,
    `${bad} must be INVALID_EMAIL, not WORK_EMAIL_REQUIRED`
  )
  assert.equal(leadWrites.length, 0)
}
check('malformed addresses → 400 INVALID_EMAIL, never WORK_EMAIL_REQUIRED')

// An empty email still reports the pre-existing payload error, because
// the contact-presence check runs first. Worth pinning so a future
// reorder does not silently change which code a client sees.
reset()
const empty = await post('')
assert.equal(empty.status, 400)
assert.equal(empty.body.error, ErrorCodes.INVALID_PAYLOAD, 'empty contact is a payload error')
check('an empty email is still INVALID_PAYLOAD from the contact check')

// A work address proceeds all the way through to OTP dispatch.
reset()
const work = await post('procurement@acme.com')
assert.equal(work.status, 200, 'a work address is accepted')
assert.ok(work.body.rfqId, 'an rfqId was issued — the OTP path ran')
assert.equal(work.body.emailMasked.endsWith('@acme.com'), true)
assert.equal(leadWrites.length, 1, 'lead row written')
assert.equal(ipAudits, 1, 'consent IP row written')
check('a work address proceeds to OTP dispatch and writes its audit rows')

resetLeadUpsertExecutor()
resetConsentIpAuditWriter()
server.close()
console.log(`\nAll ${passed} checks passed.\n`)
