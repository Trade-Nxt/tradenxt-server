// Admin panel hardening — task 6. Run: npm run test:admin-security
//
// Drives the real admin router through a real Express app: login rate
// limiting, JWT algorithm pinning, and CSRF on the state-changing forms.
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import express from 'express'
import cookieParser from 'cookie-parser'
import { spawn } from 'node:child_process'
import jwt from 'jsonwebtoken'

// Set before anything imports config — it reads the env once, at import.
// These suites simulate separate callers with X-Forwarded-For, which is
// the job a reverse proxy does in production. Since the trust boundary
// landed, that header is ignored unless the peer is a declared proxy —
// so the harness declares itself one.
process.env.TRUST_PROXY_LIST ??= 'trust-all'
process.env.ADMIN_JWT_SECRET ??= 'test-secret-not-a-real-one'
process.env.ADMIN_EMAIL ??= 'envadmin'
process.env.MAIL_TRANSPORT ??= 'stub'

const { adminRoutes } = await import('../src/controllers/adminController.ts')
const { ADMIN_COOKIE } = await import('../src/services/adminAuth.ts')
const { CSRF_COOKIE } = await import('../src/middleware/adminCsrf.ts')
const { adminLoginPolicy } = await import('../src/middleware/adminLoginRateLimit.ts')
const { InMemoryRateLimitStore, setRateLimitStore } = await import(
  '../src/services/rateLimitStore.ts'
)

let passed = 0
const check = (label: string) => {
  passed += 1
  console.log(`  ✓ ${label}`)
}

const SECRET = process.env.ADMIN_JWT_SECRET as string

const app = express()
app.use(cookieParser())
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
const router = express.Router()
adminRoutes(router)
app.use('/api', router)

const server = app.listen(0)
await new Promise<void>((resolve) => server.once('listening', () => resolve()))
const port = (server.address() as AddressInfo).port
const base = `http://127.0.0.1:${port}/api/admin`

const form = async (
  path: string,
  body: Record<string, string>,
  headers: Record<string, string> = {}
) => {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(body).toString(),
    redirect: 'manual',
  })
  const text = await res.text()
  return { status: res.status, retryAfter: res.headers.get('retry-after'), text }
}

const freshLimiter = () => setRateLimitStore(new InMemoryRateLimitStore())

// ─── 1. Login rate limit ─────────────────────────────────────

console.log('\n1. login brute force is capped')
freshLimiter()

for (let i = 1; i <= adminLoginPolicy.max; i += 1) {
  const res = await form('/login', { email: 'nobody', password: 'wrong' }, {
    'x-forwarded-for': '10.1.1.1',
  })
  assert.equal(res.status, 401, `attempt ${i} reached the handler and was rejected on creds`)
  assert.equal(res.retryAfter, null, 'no Retry-After while under the limit')
}
check(`${adminLoginPolicy.max} attempts reach the login handler`)

const blocked = await form('/login', { email: 'nobody', password: 'wrong' }, {
  'x-forwarded-for': '10.1.1.1',
})
assert.equal(blocked.status, 429, 'the 6th attempt is rate limited')
assert.ok(blocked.retryAfter, 'Retry-After header present')
const retryAfter = Number(blocked.retryAfter)
assert.ok(Number.isInteger(retryAfter), 'Retry-After is an integer')
assert.ok(retryAfter > 0, 'Retry-After is positive')
assert.ok(
  retryAfter <= adminLoginPolicy.windowMs / 1000,
  'Retry-After is within the window'
)
check(`the next attempt is 429 with Retry-After ${retryAfter}s`)

// A blocked attempt must not push the window forward.
const blockedAgain = await form('/login', { email: 'nobody', password: 'wrong' }, {
  'x-forwarded-for': '10.1.1.1',
})
assert.equal(blockedAgain.status, 429)
assert.ok(
  Number(blockedAgain.retryAfter) <= retryAfter,
  'a rejected attempt does not extend its own lockout'
)
check('a further attempt is 429 and does not extend the window')

// A different IP has its own budget.
const otherIp = await form('/login', { email: 'nobody', password: 'wrong' }, {
  'x-forwarded-for': '10.2.2.2',
})
assert.equal(otherIp.status, 401, 'another IP is unaffected')
check('the limit is per IP, not global')

// ─── 2. JWT algorithm pinning ────────────────────────────────

console.log('\n2. algorithm confusion is rejected')
freshLimiter()

const validToken = jwt.sign({ sub: 'envadmin', email: 'envadmin' }, SECRET, {
  algorithm: 'HS256',
  expiresIn: 3600,
})

// Sanity: a properly signed token IS accepted, so the checks below are
// rejecting the algorithm rather than everything.
const good = await fetch(`${base}/queue`, {
  headers: { cookie: `${ADMIN_COOKIE}=${validToken}` },
  redirect: 'manual',
})
await good.text()
assert.notEqual(good.status, 302, 'a valid HS256 token is not bounced to login')
check(`a valid HS256 token is accepted (${good.status})`)

/** Hand-built alg=none token with an empty signature. */
const b64 = (o: unknown) =>
  Buffer.from(JSON.stringify(o)).toString('base64url')
const noneToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  sub: 'envadmin',
  email: 'envadmin',
  exp: Math.floor(Date.now() / 1000) + 3600,
})}.`

const noneRes = await fetch(`${base}/queue`, {
  headers: { cookie: `${ADMIN_COOKIE}=${noneToken}` },
  redirect: 'manual',
})
await noneRes.text()
assert.equal(noneRes.status, 302, 'alg=none is rejected')
assert.equal(
  noneRes.headers.get('location'),
  '/api/admin/login',
  'and bounced to login, not served'
)
check('alg=none token is rejected by requireAdmin')

// HS-family confusion: a token signed HS384 with the same secret must not
// be accepted, because only HS256 is allowed.
const hs384 = jwt.sign({ sub: 'envadmin', email: 'envadmin' }, SECRET, {
  algorithm: 'HS384',
  expiresIn: 3600,
})
const hs384Res = await fetch(`${base}/queue`, {
  headers: { cookie: `${ADMIN_COOKIE}=${hs384}` },
  redirect: 'manual',
})
await hs384Res.text()
assert.equal(hs384Res.status, 302, 'a non-HS256 algorithm is rejected even with the right secret')
check('HS384 signed with the same secret is rejected — only HS256 is allowed')

// Garbage in the cookie is rejected rather than throwing.
const junk = await fetch(`${base}/queue`, {
  headers: { cookie: `${ADMIN_COOKIE}=not-a-jwt` },
  redirect: 'manual',
})
await junk.text()
assert.equal(junk.status, 302)
check('a malformed token is rejected cleanly')

// ─── 3. CSRF ─────────────────────────────────────────────────

console.log('\n3. CSRF on state-changing admin forms')
freshLimiter()

const session = `${ADMIN_COOKIE}=${validToken}`
const CSRF = 'a'.repeat(64)

// Logout is the end-to-end case: it needs no database, so the success
// path is observable. Approve is asserted for the rejection cases.
const logoutNoToken = await form('/logout', {}, { cookie: `${session}; ${CSRF_COOKIE}=${CSRF}` })
assert.equal(logoutNoToken.status, 400, 'missing form token is a bad request')
check('logout without a CSRF token → 400')

const logoutMismatch = await form(
  '/logout',
  { _csrf: 'b'.repeat(64) },
  { cookie: `${session}; ${CSRF_COOKIE}=${CSRF}` }
)
assert.equal(logoutMismatch.status, 400, 'mismatched token is a bad request')
check('logout with a mismatched CSRF token → 400')

const logoutOk = await form(
  '/logout',
  { _csrf: CSRF },
  { cookie: `${session}; ${CSRF_COOKIE}=${CSRF}` }
)
assert.equal(logoutOk.status, 302, 'matching token is accepted')
assert.equal(logoutOk.text.includes('Missing CSRF'), false)
check('logout with the matching CSRF token → 302 (success path)')

// No cookie at all — an attacker's forged POST carries the session but
// cannot know or set the token.
const noCookie = await form('/logout', { _csrf: CSRF }, { cookie: session })
assert.equal(noCookie.status, 400, 'no CSRF cookie is a bad request')
check('a forged POST with no CSRF cookie → 400')

// Approve: same guard, ahead of the database check.
const approveNoToken = await form(
  '/quote/TXQ-2026-00001/approve',
  {},
  { cookie: `${session}; ${CSRF_COOKIE}=${CSRF}` }
)
assert.equal(approveNoToken.status, 400, 'approve without a token is rejected before any work')
check('approve without a CSRF token → 400')

const approveMismatch = await form(
  '/quote/TXQ-2026-00001/approve',
  { _csrf: 'c'.repeat(64) },
  { cookie: `${session}; ${CSRF_COOKIE}=${CSRF}` }
)
assert.equal(approveMismatch.status, 400)
check('approve with a mismatched CSRF token → 400')

// ─── 4. Rendered forms carry the token ───────────────────────

console.log('\n4. rendered pages mint and embed the token')
freshLimiter()

const page = await fetch(`${base}/queue`, {
  headers: { cookie: session },
  redirect: 'manual',
})
const html = await page.text()
const setCookie = page.headers.get('set-cookie') ?? ''

if (page.status === 200) {
  assert.ok(setCookie.includes(CSRF_COOKIE), 'a CSRF cookie is issued')
  assert.ok(html.includes('name="_csrf"'), 'and echoed in the form')
  assert.ok(!setCookie.includes('HttpOnly'), 'the CSRF cookie is readable by the page')
  assert.ok(setCookie.includes('SameSite=Strict'), 'and still SameSite=Strict')
  check('the queue page issues a readable, SameSite=Strict CSRF cookie and embeds it')
} else {
  // Without Mongo the queue renders a 503 service page; the cookie is
  // still minted by the middleware ahead of it.
  assert.ok(setCookie.includes(CSRF_COOKIE), 'the token is minted before the DB check')
  assert.ok(!setCookie.includes('HttpOnly'), 'the CSRF cookie is readable by the page')
  assert.ok(setCookie.includes('SameSite=Strict'), 'and still SameSite=Strict')
  check(`CSRF cookie minted ahead of the database check (page returned ${page.status})`)
}

// The session cookie must still be locked down — the CSRF layer adds to
// it rather than replacing it.
const loginPage = await fetch(`${base}/login`, { redirect: 'manual' })
await loginPage.text()
assert.equal(loginPage.status, 200, 'the login page is public')
check('the login page remains reachable without a session')

// ─── 5. Seed script input contract ───────────────────────────

console.log('\n5. the admin seeder refuses bad input')

/** Run the seeder with the given stdin, return exit code + stderr. */
const runSeeder = (stdin: string) =>
  new Promise<{ code: number; stderr: string; stdout: string }>((resolve) => {
    const child = spawn('npx', ['tsx', 'scripts/seed-admins.ts'], {
      shell: true,
      env: { ...process.env, MONGO_URI: '' },
    })
    let stderr = ''
    let stdout = ''
    child.stderr.on('data', (d: Buffer) => (stderr += d.toString()))
    child.stdout.on('data', (d: Buffer) => (stdout += d.toString()))
    child.on('close', (code) => resolve({ code: code ?? -1, stderr, stdout }))
    child.stdin.end(stdin)
  })

const empty = await runSeeder('')
assert.notEqual(empty.code, 0, 'empty stdin exits non-zero')
assert.match(empty.stderr, /expected 2 passwords/, 'and says what it wanted')
assert.equal(empty.stdout, '', 'nothing written to stdout on failure')
check('empty stdin → non-zero exit with a clear message')

const tooFew = await runSeeder('only-one-line\n')
assert.notEqual(tooFew.code, 0, 'one password for two accounts exits non-zero')
assert.match(tooFew.stderr, /got 1/)
check('too few passwords → non-zero exit')

const blank = await runSeeder('   \nsecond\n')
assert.notEqual(blank.code, 0, 'a blank password is refused')
assert.match(blank.stderr, /password for salesops is empty/)
check('a blank password → non-zero exit naming the account')

// With two usable passwords it gets past the input contract and stops on
// the missing database — proving the read succeeded without ever putting
// a password anywhere observable.
const noDb = await runSeeder('first-pw\nsecond-pw\n')
assert.notEqual(noDb.code, 0, 'no Mongo means no seed')
assert.match(noDb.stderr, /no Mongo connection/)
assert.equal(noDb.stderr.includes('first-pw'), false, 'never echoes a password')
assert.equal(noDb.stdout.includes('first-pw'), false)
check('valid input reaches the DB step, and no password is ever echoed')

server.close()
console.log(`\nAll ${passed} checks passed.\n`)
