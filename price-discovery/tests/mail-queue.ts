// Mail retry queue — gap #3. Run with: npm run test:mail-queue
//
// Drives the queue with an injected clock, so the full 1m → 5m → 15m →
// 1h → 6h schedule is exercised in milliseconds. `stub-fail` makes every
// send throw, which is what a provider outage looks like from here.
import assert from 'node:assert/strict'
import type { MailJob } from '../src/services/mailQueue.ts'
import type { PricedQuote } from '../src/services/pdfRenderer.ts'

// Set before anything imports config — it reads the env once, at import.
// Done here rather than in the npm script so the command stays the same
// on Windows and POSIX without pulling in cross-env.
process.env.MAIL_TRANSPORT ??= 'stub-fail'

const { config } = await import('../src/config.ts')
const { deliverQuote } = await import('../src/services/quoteOrchestrator.ts')
const {
  InMemoryMailQueueStore,
  setMailQueueStore,
  getMailQueueStore,
  runMailQueueTick,
  enqueueMail,
  setQuoteStatusUpdater,
} = await import('../src/services/mailQueue.ts')

assert.equal(
  config.mail.transport,
  'stub-fail',
  'this test needs MAIL_TRANSPORT=stub-fail'
)

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

function quoteFixture(quoteRef: string): PricedQuote {
  return {
    quoteRef,
    createdAt: '2026-09-16T10:00:00Z',
    validUntil: '2026-10-16T10:00:00Z',
    buyer: {
      companyName: 'Acme Industries Pvt Ltd',
      email: 'procurement@acme.co.in',
      mobile: '+91 98765 43210',
      industry: 'Manufacturing',
      deliveryState: 'Karnataka',
      deliveryPincode: '560068',
    },
    zoneId: 'IN-SOUTH',
    lines: [
      {
        itemCode: 'ADH-3M-9448',
        name: '3M 9448 Double-Sided Tape 25mm × 50m',
        qty: 40,
        uom: 'roll',
        unitPrice: 385,
        lineSubtotal: 15400,
        gstRate: 0.18,
        gstAmount: 2772,
        lineTotal: 18172,
        pricingRuleVersion: 'v2026.09',
      },
    ],
    subtotal: 15400,
    totalGst: 2772,
    grandTotal: 18172,
    currency: 'INR',
  }
}

const only = async (): Promise<MailJob> => {
  const jobs = await getMailQueueStore().list()
  assert.equal(jobs.length, 1, 'expected exactly one job')
  return jobs[0]
}

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

// ─── 1. A failed send enqueues instead of throwing ───────────

console.log('\n1. deliverQuote parks a failed send on the queue')
setMailQueueStore(new InMemoryMailQueueStore())

const result = await deliverQuote(quoteFixture('TXQ-2026-Q0001'))

assert.equal(result.delivered, false, 'delivery should report failure, not throw')
check('deliverQuote resolved with delivered:false (OTP not wasted)')

let job = await only()
assert.equal(job.status, 'pending')
assert.equal(job.attempts, 0)
assert.equal(job.quoteId, 'TXQ-2026-Q0001')
assert.equal(job.to, 'procurement@acme.co.in')
assert.match(job.subject, /TXQ-2026-Q0001/)
assert.ok(job.attachment, 'PDF must be stored on the job')
assert.equal(job.attachment?.mimeType, 'application/pdf')
assert.ok(job.attachment!.content.byteLength > 1000, 'rendered PDF looks real')
assert.ok(job.lastError, 'failure reason recorded')
check(`job queued pending with the rendered PDF (${job.attachment!.content.byteLength} bytes)`)

// ─── 2. Backoff schedule ─────────────────────────────────────

console.log('\n2. attempts follow 1m → 5m → 15m → 1h → 6h, then die')
const enqueuedAt = job.createdAt.getTime()
assert.equal(
  job.nextAttemptAt.getTime() - enqueuedAt,
  1 * MINUTE,
  'first retry one minute after the inline failure'
)
check('first retry scheduled at +1m')

// A tick before the job is due must not touch it.
let tick = await runMailQueueTick(new Date(enqueuedAt + 30 * 1000))
assert.deepEqual(tick, { recovered: 0, sent: 0, requeued: 0, dead: 0 })
assert.equal((await only()).attempts, 0, 'not due yet — no attempt burned')
check('a tick before nextAttemptAt is a no-op')

const expectedGaps = [5 * MINUTE, 15 * MINUTE, 1 * HOUR, 6 * HOUR]
let clock = enqueuedAt + 1 * MINUTE

for (let attempt = 1; attempt <= 5; attempt += 1) {
  tick = await runMailQueueTick(new Date(clock))
  job = await only()

  assert.equal(job.attempts, attempt, `attempt ${attempt} recorded`)
  assert.equal(job.lockedAt, null, 'lock released after the attempt')
  assert.match(job.lastError ?? '', /stub-fail/, 'provider error recorded')

  if (attempt < 5) {
    assert.equal(tick.requeued, 1)
    assert.equal(job.status, 'pending')
    const gap = job.nextAttemptAt.getTime() - clock
    assert.equal(gap, expectedGaps[attempt - 1], `gap after attempt ${attempt}`)
    check(`attempt ${attempt} failed → pending, next in ${gap / MINUTE}m`)
    clock += gap
  } else {
    assert.equal(tick.dead, 1)
    assert.equal(job.status, 'dead')
    check(`attempt 5 failed → dead-lettered after ${config.mailQueue.maxAttempts} attempts`)
  }
}

// A dead job is never picked up again.
tick = await runMailQueueTick(new Date(clock + 24 * HOUR))
assert.deepEqual(tick, { recovered: 0, sent: 0, requeued: 0, dead: 0 })
assert.equal((await only()).attempts, 5, 'dead job stays at 5 attempts')
check('dead jobs are not retried')

// ─── 3. Recovery from a crash mid-send ───────────────────────

console.log('\n3. a worker that dies mid-send does not double-send')
setMailQueueStore(new InMemoryMailQueueStore())

const crashT0 = new Date('2026-09-16T12:00:00Z')
await enqueueMail({
  quoteId: 'TXQ-2026-Q0002',
  mail: {
    to: 'buyer@example.com',
    toName: 'Example',
    subject: 'Your TradeNXT quotation TXQ-2026-Q0002',
    html: '<p>quote</p>',
  },
  lastError: 'simulated outage',
  now: crashT0,
})

// Claim the job and then "crash" — the process dies before the result is
// written back, leaving the job stuck in `sending`.
const store = getMailQueueStore()
const claimed = await store.claimDue(new Date(crashT0.getTime() + 1 * MINUTE))
assert.ok(claimed)
assert.equal(claimed!.status, 'sending')
assert.equal(claimed!.attempts, 1, 'attempt charged at claim time, not after the send')
check('claim sets status=sending and burns the attempt up front')

// While the lock is fresh, nobody else may take it.
tick = await runMailQueueTick(new Date(crashT0.getTime() + 2 * MINUTE))
assert.equal(tick.recovered, 0, 'lock still fresh')
assert.equal((await only()).attempts, 1, 'no second send while locked')
check('a fresh sending lock blocks a second worker')

// Past the stale window, the job comes back to pending.
const afterStale = new Date(
  crashT0.getTime() + 1 * MINUTE + config.mailQueue.staleLockMs + 1000
)
tick = await runMailQueueTick(afterStale)
assert.equal(tick.recovered, 1, 'stale lock recovered')
job = await only()
assert.equal(job.attempts, 2, 'recovery retried once, attempt 1 not replayed for free')
check('a lock stale for >2m returns to pending and is retried')

// ─── 4. Enqueue is deduplicated per quote ────────────────────

console.log('\n4. one in-flight job per quote')
setMailQueueStore(new InMemoryMailQueueStore())

const first = await enqueueMail({
  quoteId: 'TXQ-2026-Q0003',
  mail: { to: 'b@e.com', toName: 'E', subject: 's', html: '<p>h</p>' },
  lastError: 'outage',
})
const second = await enqueueMail({
  quoteId: 'TXQ-2026-Q0003',
  mail: { to: 'b@e.com', toName: 'E', subject: 's', html: '<p>h</p>' },
  lastError: 'outage again',
})

assert.equal(second.id, first.id, 'same job returned, not a duplicate')
assert.equal((await getMailQueueStore().list()).length, 1)
check('re-enqueuing an in-flight quote does not create a second job')

// ─── 5. Recovery once the provider comes back ────────────────

console.log('\n5. a job sends once the provider recovers')
setMailQueueStore(new InMemoryMailQueueStore())

const recoverT0 = new Date('2026-09-16T14:00:00Z')
await enqueueMail({
  quoteId: 'TXQ-2026-Q0004',
  mail: { to: 'b@e.com', toName: 'E', subject: 's', html: '<p>h</p>' },
  lastError: 'outage',
  now: recoverT0,
})

// Provider is back: swap the transport out from under the queue.
;(config.mail as { transport: string }).transport = 'stub'

tick = await runMailQueueTick(new Date(recoverT0.getTime() + 1 * MINUTE))
assert.equal(tick.sent, 1)
job = await only()
assert.equal(job.status, 'sent')
assert.equal(job.attempts, 1)
assert.equal(job.lastError, null, 'error cleared on success')
check('a due job sends on the first attempt once the provider is back')

tick = await runMailQueueTick(new Date(recoverT0.getTime() + 2 * HOUR))
assert.deepEqual(tick, { recovered: 0, sent: 0, requeued: 0, dead: 0 })
assert.equal((await only()).attempts, 1, 'sent job is never re-sent')
check('a sent job is never picked up again')

// ─── 6. Retry success reports back to the quote ──────────────

console.log('\n6. a retry-delivered quote is marked delivered')
setMailQueueStore(new InMemoryMailQueueStore())

// Stands in for db/stores/markQuoteDelivered, which needs Mongo. What is
// under test here is the seam: that the worker calls the updater with the
// right quote on success, and only on success.
const quotes = new Map<string, string>([['TXQ-2026-Q0005', 'approved']])
const updaterCalls: string[] = []
setQuoteStatusUpdater(async (quoteId: string) => {
  updaterCalls.push(quoteId)
  const current = quotes.get(quoteId)
  // Mirrors the real updater's guard: only advance a deliverable status.
  if (current === 'approved' || current === 'pending_delivery') {
    quotes.set(quoteId, 'delivered')
  }
})

const statusT0 = new Date('2026-09-16T16:00:00Z')
;(config.mail as { transport: string }).transport = 'stub-fail'
await enqueueMail({
  quoteId: 'TXQ-2026-Q0005',
  mail: { to: 'b@e.com', toName: 'E', subject: 's', html: '<p>h</p>' },
  lastError: 'outage',
  now: statusT0,
})

// First attempt fails — the quote must NOT be touched.
tick = await runMailQueueTick(new Date(statusT0.getTime() + 1 * MINUTE))
assert.equal(tick.requeued, 1)
assert.deepEqual(updaterCalls, [], 'a failed send does not mark the quote delivered')
assert.equal(quotes.get('TXQ-2026-Q0005'), 'approved')
check('a failed retry leaves the quote status alone')

// Provider recovers — the retry succeeds and the quote flips.
;(config.mail as { transport: string }).transport = 'stub'
tick = await runMailQueueTick(new Date(statusT0.getTime() + 6 * MINUTE))
assert.equal(tick.sent, 1)
assert.deepEqual(updaterCalls, ['TXQ-2026-Q0005'], 'called once, with the job quoteId')
assert.equal(
  quotes.get('TXQ-2026-Q0005'),
  'delivered',
  'approved → delivered after a retry-delivered send'
)
check('retry success flips the quote from approved to delivered')

// An updater that throws must not fail the job — the mail is already gone.
setMailQueueStore(new InMemoryMailQueueStore())
setQuoteStatusUpdater(async () => {
  throw new Error('mongo unavailable')
})
await enqueueMail({
  quoteId: 'TXQ-2026-Q0006',
  mail: { to: 'b@e.com', toName: 'E', subject: 's', html: '<p>h</p>' },
  lastError: 'outage',
  now: statusT0,
})
tick = await runMailQueueTick(new Date(statusT0.getTime() + 1 * MINUTE))
assert.equal(tick.sent, 1, 'job still counts as sent')
assert.equal((await only()).status, 'sent', 'job is not re-queued for a status-write failure')
check('a failing status updater does not re-queue an already-sent mail')

// Leave no updater behind for anything importing this module later.
setQuoteStatusUpdater(null)

console.log(`\nAll ${passed} checks passed.\n`)
