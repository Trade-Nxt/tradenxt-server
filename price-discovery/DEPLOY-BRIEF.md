# Deploy brief — TradeNXT Price Discovery Portal

For Arin. Written 2026-09-19 against backend `main` @ `7834170` and frontend v2. Third end-to-end run passed every phase (§2b); three cleanup commits landed after it (§2c). Six further commits landed after that — PDF work (§2d, §2e) and the admin-panel date fix (§2e).

> **Pending work lives in `docs/ARIN-HANDOFF.md`, inside the backend repo.** That document is the
> punch list: what is stubbed, what is verified, what Arin owns. This brief covers *how to deploy*;
> that one covers *what is left*. Read both.


---

## 1. Repos and runtime

| | |
|---|---|
| Backend | `Trade-Nxt/tradenxt-price-discovery`, branch `main` |
| Frontend | TBD — currently a bare folder (`eshop-frontend-v2`). Repo pending Pranshu access |
| Runtime | **Node 20+** (`package.json` engines: `>=20.0.0`). Verified on Node 24 |
| Build | `npm ci && npm run build` → `dist/`, start with `npm start` (`node dist/index.js`) |

---

## 2. Upstream dependency — handled, but know what it does

`src/services/tradenxtClient.ts` now has a **stub fallback** (commit `ac6ccc4`). Every call catches
network errors and non-2xx answers, logs a warning, and returns typed stub data instead of throwing.
The RFQ flow completes end to end with the upstream dead — verified: `/rfq/verify` returns 200 with a
real quoteRef, PDF and all.

The four `tradenxt-server` endpoints are **still owed** by Pranshu's team:
`/catalog/products/public`, `/catalog/pricing/calculate`, `/customers/ensure-lead`, and the
service-user JWT. Until they land, every quote is priced by the stub.

**Do not ship to real buyers on stub pricing.** Stub-priced lines carry
`pricingRuleVersion: "stub-fallback"`, and a stub-priced quote logs
`[tradenxtClient] calculatePricing upstream unreachable, using stub` on every call. Alert on that log
line in production — it is the difference between a real quotation and an invented number, and the
buyer cannot tell them apart from the PDF.


## 2a. Bugs found in end-to-end testing — ALL FIXED (2026-09-18)

Five fixes landed after the second e2e run, one commit each, on top of `ac6ccc4`.

**quoteRef collision on restart — FIXED (`e4d3160`).** `quoteOrchestrator` held `let counter = 100`
in process memory, so the first quote after any restart re-used an existing ref, hit the unique index
and 500'd `/rfq/verify` with the buyer's OTP already spent. It would also have collided constantly
across replicas. Now an atomic `counter` collection (`findOneAndUpdate` `$inc`/`upsert`), seeded on
first boot above the highest existing quoteRef so old data does not collide. Verified: restart, then
the next quote issued `00003` rather than repeating `00001`.

**Admin login 500 on missing ADMIN_JWT_SECRET — FIXED (`7b92fb9`).** The process now refuses to boot,
naming the variable, instead of failing at the first login with
`secretOrPrivateKey must have a value`. **This is a breaking deploy change: every environment must
set `ADMIN_JWT_SECRET` before this commit ships, or the service will not start.** That is intended —
the admin panel was never usable without it.

**Admin login field-name mismatch — FIXED (`6af8a4b`).** The handler accepts `username` or `email`.
A missing identifier now returns 400 rather than 401, since that is a malformed request rather than
a failed authentication.

**OTP stored in plaintext — FIXED (`963011d`).** `rfqOtp.code` is gone; `rfqOtp.codeHash` holds a
bcrypt hash at cost 10, verified with `bcrypt.compare`. Read access to Mongo is no longer enough to
verify someone else's RFQ. Note for whoever writes the next e2e test: the OTP can no longer be read
from the database — take it from the stub mailer's log line.

**Orphan rfqOtp rows on mail failure — FIXED (`b2822f7`).** `/rfq/start` now mints the OTP, sends the
mail, and persists only on success. A failed send leaves nothing behind. The lead and consent-audit
rows are still written earlier, which is deliberate — consent is captured even when the OTP is never
verified.

### Admin API callers: CSRF goes in the BODY, not a header

The approve, reject and logout endpoints require the CSRF token in the request **body** as `_csrf`,
form-urlencoded — **not** in an `X-CSRF-Token` header. The token is issued as the readable
`pd_admin_csrf` cookie when an admin page is rendered; a scripted caller must echo that cookie's
value in the `_csrf` field. Posting JSON with a header will be rejected with 400.

## 2b. Third end-to-end run — ALL PHASES PASSED (2026-09-18)

Run against `b2822f7` with the five bug fixes in. Every phase that was blocked before now passes.

- **Buyer flow** — RFQ start → OTP → verify → 200 with a quoteRef, priced by the stub fallback
  (`pricingRuleVersion: "stub-fallback"`), PDF rendered, lead and consent audit written, raw IP in
  `consentIpAudit`.
- **Admin flow** — login as `salesops` (the `username` field now works), a held quote appeared in the
  review queue, approve succeeded, status went `held` → `delivered` with `approvedBy: salesops`.
- **Mail retry queue** — with SMTP broken, `/rfq/verify` returned **200** (not 500) with the "on its
  way" wording and parked the quotation mail; the job showed `pending` with the real
  `535 Authentication Failed`; after restoring the mailer the worker sent it on attempt 1 and the
  quote flipped `pending_delivery` → `delivered`. Gap #3 works end to end, including the
  quote-status writeback.
- **quoteRef** — sequential across restarts (00001, 00002, 00003), no collisions.
- **OTP at rest** — `rfqOtp` holds only `codeHash`; no plaintext anywhere.

### Two things a test author needs to know

**The OTP is only obtainable from the mailer log line**, and only when `MAIL_TRANSPORT=stub`. It is
hashed in the database and the plaintext never leaves the request that created it.

**You cannot start an RFQ with SMTP broken.** OTP mail is deliberately not queued, and since
`b2822f7` nothing is persisted until the send succeeds — so `/rfq/start` 500s and leaves no row. To
exercise the retry queue, take the OTP with a working mailer first, then break SMTP before calling
`/rfq/verify`. The quotation mail is the queued one.


## 2c. Cleanup commits after the passing run

**`9058edb` — .env is loaded automatically.** The backend now calls `dotenv/config` as its first
import. **The `set -a; source .env; set +a` prefix is no longer needed** — `npm run dev` and
`npm start` read .env by themselves. This also removes a real deploy hazard: under a process manager
the old build started on defaults (localhost Mongo, stub mailer, no captcha) with nothing in the log
to say the configuration had been ignored. Injecting real environment variables from a secrets
manager still works and still takes precedence.

**`d04d7c0` — stale docs corrected.** `HANDOFF-Package-A-B.md` said three endpoints were pending
(it is four, including the service-user JWT) and that "the scaffold's stub client works" when no
stub existed. Both now say what is true and when it became true.

**`7834170` — X-Forwarded-For is no longer trusted blindly.** This replaces the deploy contract in
§5 below with an enforced mechanism. See that section.


## 2d. Quotation PDF is now an Indian tax invoice (2026-09-19)

The line-item table was rebuilt from a 4-column price list into a 10-column tax invoice:
`Sr | Description | HSN | Qty | UOM | Unit Price | Taxable Value | GST Rate | GST Amount | Total`,
closing with Subtotal, Total GST and Grand Total, plus a **You saved** line whenever a line carries
an MRP above its quoted unit price.

To feed it, the quote line gained nine optional catalogue fields — `brand`, `category`,
`categoryId`, `unit`, `packSize`, `packLabel`, `packUom`, `hsnCode`, `description` — plus `mrp`.
**All of them are optional on purpose.** Quotes frozen before this change still load and still
render; the renderer prints an em dash where a value is missing rather than failing. Nothing was
removed or renamed, so this is additive for the frontend and for the admin panel.

### The HSN codes are NOT verified — read this before anyone forwards a quote to an accountant

Every PDF now carries this line in its footer, and it is there deliberately:

> HSN codes and GST rates on this quotation are provisional. Please verify with your tax
> registration before use for statutory purposes.

While pricing still comes from the stub fallback (§2), **every line prints HSN `00000000` at a flat
18% GST**, and the description reads "Stub product — upstream pricing service unavailable". Those
values are self-identifying fakes by design: `00000000` is not a code anyone can mistake for a real
classification. The document now *looks* like a statutory invoice, which makes the gap between
looking authoritative and being authoritative the main risk to manage at launch. Do not let the
tax-invoice layout ship to real buyers before `tradenxt-server` supplies real HSN codes and rates.

For the same reason the stub sets **no** `mrp`. Inventing one would print a fabricated savings
figure on a document a buyer may rely on, so the "You saved" line simply does not appear until real
catalogue data arrives.

### Known cosmetic issue

Issue and generation dates are formatted in UTC, so a quote raised late in the IST evening prints
the previous calendar day. Cosmetic only — `validUntil` is computed from the stored timestamp, not
from the printed string. Worth fixing before launch.

## 2e. Admin panel dates now render in IST (2026-09-19)

The admin queue formatted timestamps with `toLocaleString('en-IN')` and no `timeZone`, so it
followed the process clock — UTC on every deployment. An admin looking at a quote raised after
05:30 IST saw the previous day. Same bug the PDF had, fixed the same way.

Both now share `src/services/date.ts`. **Use that helper for any new user-facing date.** Stored
timestamps stay UTC; only rendering is localised.

## 3. Environment variables

Every variable read anywhere in `src/`. Defaults come from `src/config.ts` unless noted.

### Required in production

| Variable | Sensitive | Purpose |
|---|---|---|
| `MONGO_URI` | **yes** | Mongo connection string. Default `mongodb://localhost:27017` is dev-only |
| `MONGO_DB` | no | Database name. Default `tradenxt` |
| `TRADENXT_SERVER_URL` | no | Base URL of `tradenxt-server`. Default `http://localhost:3000/api/v1` — **must** be set in prod, see §2 |
| `TRADENXT_SERVICE_TOKEN` | **yes** | Bearer token for the `tradenxt-server` service user |
| `MAIL_TRANSPORT` | no | `stub` \| `stub-fail` \| `nodemailer` \| `zeptomail`. Unset = inferred from whichever credentials exist. **Never `stub` or `stub-fail` in prod** |
| `SMTP_HOST` | no | Currently `smtp.zoho.in` (India region — `.com` is the global host) |
| `SMTP_PORT` | no | `587` (STARTTLS). Default 587 |
| `SMTP_USER` | **yes** | SMTP username, currently `info@tradenxt.in` |
| `SMTP_PASS` | **yes** | Zoho **application-specific** password, not the account password |
| `SMTP_SECURE` | no | Implicit TLS. Defaults on for 465, off for 587 |
| `MAIL_FROM` | no | Envelope sender address |
| `MAIL_FROM_NAME` | no | Display name. Currently `TradeNXT™ By ProcurAI Technologies` — non-ASCII, RFC 2047-encoded automatically, verified live |
| `ADMIN_JWT_SECRET` | **yes** | Signs admin session JWTs. Long random string. Rotating it logs every admin out |
| `TURNSTILE_SECRET` | **yes** | Cloudflare Turnstile server-side key. Unset = captcha auto-passes (dev only) |

### Optional — tuning, safe defaults

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Set `production`. Also makes cookies `Secure` and Mongo failures fatal at boot |
| `PORT` | `3001` | HTTP listen port |
| `RATE_LIMIT_RFQ_START_MAX` / `_WINDOW_MS` | `5` / `900000` | Per-IP sliding window on `/rfq/start` |
| `RATE_LIMIT_RFQ_VERIFY_MAX` / `_WINDOW_MS` | `10` / `900000` | Per-IP window on `/rfq/verify` |
| `RATE_LIMIT_CATALOGUE_MAX` / `_WINDOW_MS` | `60` / `60000` | Per-IP window on `/catalogue` |
| `RATE_LIMIT_ADMIN_LOGIN_MAX` / `_WINDOW_MS` | `5` / `900000` | Per-IP window on `/admin/login`. Lives in `src/middleware/adminLoginRateLimit.ts`, not `config.ts` |
| `RFQ_START_RATE_PER_EMAIL` | `3` | Per-email OTP requests per hour |
| `RFQ_VERIFY_ATTEMPTS` | `5` | OTP attempts per rfqId before lockout |
| `OTP_EXPIRES_IN_SECONDS` | `600` | OTP lifetime |
| `OTP_LENGTH` | `6` | OTP digits |
| `IDEMPOTENCY_TTL_MS` | `86400000` | 24h retention for idempotency records |
| `MAIL_QUEUE_TICK_MS` | `60000` | Retry worker interval |
| `MAIL_QUEUE_MAX_ATTEMPTS` | `5` | Attempts before dead-letter |
| `MAIL_QUEUE_STALE_LOCK_MS` | `120000` | Crashed-worker lock recovery window |
| `MAIL_QUEUE_BATCH_SIZE` | `10` | Jobs claimed per tick |
| `ADMIN_SESSION_TTL_SECONDS` | `28800` | Admin session length (8h) |

### Legacy / fallback

| Variable | Sensitive | Purpose |
|---|---|---|
| `ADMIN_EMAIL` | no | Single fallback admin, used only when no `adminUser` row matches |
| `ADMIN_PASSWORD_HASH` | **yes** | bcrypt hash for that fallback account |
| `ZEPTOMAIL_TOKEN` | **yes** | Only if `MAIL_TRANSPORT=zeptomail` |
| `ZEPTOMAIL_API_URL` | no | Default `https://api.zeptomail.in/v1.1/email` |
| `ZEPTOMAIL_FROM_ADDRESS` / `_FROM_NAME` | no | Legacy fallbacks for `MAIL_FROM` / `MAIL_FROM_NAME` |

---

## 4. Services required

**MongoDB.** Use a **replica set** in production. TTL indexes exist on four collections and drive real
retention, not just tidiness:

| Collection | Index | Retention |
|---|---|---|
| `idempotencyKeys` | `expiresAt`, `expireAfterSeconds: 0` | 24h |
| `rfqOtp` | `expiresAt`, `expireAfterSeconds: 0` | 10min |
| `rateLimitBucket` | `expiresAt`, `expireAfterSeconds: 0` | one window |
| `consentIpAudit` | `consentedAt`, `expireAfterSeconds: 7776000` | **90 days — raw consent IP** |

Mongo's TTL monitor runs about once a minute, so expiry is approximate. `consentIpAudit` is the
privacy-sensitive one: it holds raw client IPs and its TTL is the retention promise.

**SMTP.** Zoho India (`smtp.zoho.in:587`, STARTTLS) with an application-specific password. Verified
live: SPF, DKIM and DMARC all pass. ZeptoMail migration is a manager decision, deferred until volume
grows.

---

## 5. Reverse proxy trust — TRUST_PROXY_LIST

Since `7834170` this is enforced in code, not merely documented.

`src/http/clientIp.ts` honours `X-Forwarded-For` **only when the connection came from a proxy listed
in `TRUST_PROXY_LIST`**. Otherwise the header is ignored and the socket address is used. Every per-IP
control depends on it: rate limiting on `/rfq/start`, `/rfq/verify`, `/catalogue` and `/admin/login`,
plus the `consentIp` written to `consentIpAudit`.

| Value | Meaning |
|---|---|
| unset / empty | **Default.** Trust nothing. X-Forwarded-For ignored entirely |
| `10.0.0.0/8,192.168.1.5` | Trust those IPs / CIDRs to set the header |
| `trust-all` | Honour the header from anyone. **Local testing only** — warns loudly at boot |

**Set this to your load balancer's IP or CIDR in production.** Leave it unset and everyone behind the
proxy shares one rate-limit bucket (visible, annoying, fixable). Set it to `trust-all` on a
public-facing deploy and per-IP limits become decorative — anyone can rotate the header past them,
and the consent trail records whatever they typed.

IPv4 CIDRs are matched properly; IPv6 must be listed by exact address. IPv4-mapped addresses are
normalised, so `::ffff:10.1.2.3` matches `10.0.0.0/8`. Express's own `trust proxy` is set from the
same list, so `req.ip` agrees with the rate limiter.

Your proxy should still overwrite the header rather than append to a client-supplied one:

```nginx
proxy_set_header X-Forwarded-For $remote_addr;   # overwrite, NOT $proxy_add_x_forwarded_for
proxy_set_header X-Real-IP $remote_addr;
```

---
## 6. Admin accounts

`scripts/seed-admins.ts`, **stdin only** — never argv (shell history, `ps`) and never env (leaks into
child processes and crash dumps).

```bash
printf '<salesops-password>\n<techops-password>\n' | npx tsx --env-file=.env scripts/seed-admins.ts
```

Reads one password per line, in the order `salesops`, `techops`. Idempotent — re-running replaces the
hashes. Prints the two usernames and `seeded`, nothing else. Exits non-zero on empty or short input.

**Run once with real passwords from the password manager.** Never commit a password or a hash.

> The accounts currently in the local dev database were seeded with throwaway test passwords
> (values `<REDACTED — set in prod secret manager>`; they were removed from this document when it
> entered version control). Those credentials must **not** reach any shared environment — re-seed
> every environment from the password manager.

---

## 7. Known gaps to handle at deploy

**~~The backend does not auto-load `.env`.~~ FIXED in `9058edb`** — `dotenv/config` is imported 
first in `src/index.ts`. No shell-source prefix, no `--env-file` flag needed. Injected environment 
variables still take precedence over the file.

**Five Mongo-backed paths were never runtime-verified** until this session. Four are now confirmed
against a live database (rate limiter pipeline, idempotency store, consent split write, admin seeder
upsert). The mail-queue retry loop remains unverified end to end because it depends on
`/rfq/verify`, which is blocked by §2.

---

## 8. Frontend build

```bash
npm ci
npm run build        # tsc --noEmit && vite build
```

Static output in `dist/`. Two options:

1. **Same domain (recommended).** Serve `dist/` and reverse-proxy `/api` to the backend. The client
   calls a relative `/api` base, so nothing needs configuring.
2. **Separate domain.** The API base is currently hardcoded as `const API_BASE = '/api'` in
   `src/api/client.ts` — there is **no** `VITE_API_BASE` yet. Cross-origin deployment needs that
   variable introduced first, plus CORS on the backend, which is not configured today.

Note the client falls back to an in-memory stub when `VITE_API_STUB=1` or the network call throws.
Make sure `VITE_API_STUB` is **not** set in a production build, or the storefront will silently serve
fake RFQ responses.
