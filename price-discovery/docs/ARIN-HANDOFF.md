# Handoff to Arin — TradeNXT Price Discovery backend

**Written:** 19 Sep 2026 (IST)
**Backend HEAD at time of writing:** `efb5650`
**Commits ahead of `origin/main` (`0bdd9e8`):** 14 at time of writing, 18 once this batch lands. **Nothing has been pushed.**

Since Arin last touched this repo the backend went from a working scaffold to something that can take real traffic: persistent rate limiting, idempotency, a mail retry queue, a consent audit trail with a 90-day IP split, admin panel hardening (CSRF, JWT algorithm pinning, login rate limit, seeded accounts), work-email validation, and a rebuilt PDF quotation. Every Mongo-backed path has now been exercised against a live database.

What is **not** real: pricing. `tradenxt-server` has not shipped its endpoints, so catalogue, pricing and customer lookup all fall back to a stub. Quotes issued today carry `pricingRuleVersion: 'stub-fallback'`, an HSN code of `00000000` and a flat 18% GST. The flow is complete end to end; the numbers in it are not. That is the single biggest thing to know before pointing real buyers at this.

Arin owns deployment configuration, the `tradenxt-server` integration, and the frontend from here. Section 6 is the punch list.

---

## 1. WhatsApp-ready summary

> Backend's done on my side. 18 commits sitting on local main, unpushed — I'll push once you confirm you've pulled nothing conflicting.
> Full handoff doc: `docs/ARIN-HANDOFF.md` in the repo. Deploy steps: `DEPLOY-BRIEF.md` at the repo root. Both come with the clone.
> Status: everything works end to end, but pricing is still stubbed until Pranshu's team ships the tradenxt-server endpoints. Quotes show fake HSN + flat 18% GST today.
> Blocking for prod: `ADMIN_JWT_SECRET` must be set (backend refuses to boot without it) and `TRUST_PROXY_LIST` must name your load balancer, or rate limiting can be spoofed.

---

## 2. What shipped

Thirteen commits ahead of `0bdd9e8` before this batch, plus five from the batch itself. Enumerated from `git log --oneline 0bdd9e8..HEAD`.

### Stub fallback

| Commit | Why |
|---|---|
| `ac6ccc4` | `tradenxtClient` now returns typed stub data whenever the upstream is unreachable or answers non-2xx, instead of throwing. Matters most on `/rfq/verify`: by then the buyer's OTP is spent, so throwing stranded them with no quote and no retry. Also corrected CLAUDE.md, which claimed this behaviour existed before it did. |

### Bug batch

| Commit | Why |
|---|---|
| `e4d3160` | `quoteRef` came from an in-process counter that reset on restart, so the first quote after any deploy collided with the unique index and 500'd `/rfq/verify` — again, after the OTP was spent. Now a durable atomic Mongo counter. |
| `7b92fb9` | Backend now refuses to boot when `ADMIN_JWT_SECRET` is unset, rather than starting with a weak default and issuing forgeable admin sessions. |
| `6af8a4b` | Admin login accepts username *or* email. The seeder creates accounts with both; only one was accepted. |
| `963011d` | OTPs were stored in plaintext. Now bcrypt-hashed at rest, same cost factor as admin passwords. |
| `b2822f7` | OTP mail is sent *before* the `rfqOtp` row is written. A failed send used to leave an orphan row the buyer could never redeem. |

### Cleanup batch

| Commit | Why |
|---|---|
| `9058edb` | `.env` is loaded automatically via `dotenv/config`. Previously needed a `set -a; source .env` prefix — forget it under a process manager and the service came up on defaults (localhost Mongo, stub mailer, no captcha) with nothing in the log to say so. |
| `d04d7c0` | Corrected stale claims in `HANDOFF-Package-A-B.md` about which upstream endpoints were pending. |
| `7834170` | `X-Forwarded-For` is no longer trusted blindly. Without this any caller could spoof the header and bypass per-IP rate limiting entirely. See `TRUST_PROXY_LIST` in section 3. |

### PDF work

| Commit | Why |
|---|---|
| `effccc6` | Quote line gained nine optional catalogue fields plus `mrp`, frozen onto the quote at issue so a re-rendered PDF cannot disagree with the one the buyer received. All optional, so quotes issued earlier still render. |
| `4b45a45` | Rebuilt the line table as a ten-column Indian tax invoice with HSN and per-line GST split. |
| `9f3436c` | Dates were rendered with `getUTC*`, so a quote raised at 01:33 IST printed the previous day. Now formatted in `Asia/Kolkata`. Stored timestamps stay UTC. |
| `ac10574` | **Partially reverted `4b45a45`.** With HSN printing `00000000` on every line the document looked authoritative while being stub data, which is worse than looking plain. Back to nine columns, no HSN, no description sub-line. Also fixed a real rendering bug: `safe()` keeps Latin-1 only, so the em dash in the stub strings was being written to the page as a literal `?`. |

### This batch

| Commit | Why |
|---|---|
| `efb5650` | Admin panel had the same UTC date bug the PDF had. Formatter moved to `services/date.ts` and shared, so the admin queue and the buyer's PDF cannot disagree about a quote's date. |
| — | `docs/ARIN-HANDOFF.md` (this file), CLAUDE.md refresh, DEPLOY-BRIEF pointer, removal of the superseded `HANDOFF-TO-NEW-CHAT.md`. |

---

## 3. Environment variables

Every variable the code actually reads, gathered from `src/config.ts` and `scripts/seed-admins.ts`.

### Required

| Variable | Sensitive | Purpose | Dev | Prod |
|---|---|---|---|---|
| `ADMIN_JWT_SECRET` | **yes** | Signs admin session cookies. **The backend refuses to boot without it** — deliberate, see `validateBootConfig.ts`. | any random string | `openssl rand -hex 32`, stored in a real secret manager |
| `MONGO_URI` | **yes** | Connection string. | `mongodb://localhost:27017` | Atlas SRV URI with credentials |
| `MONGO_DB` | no | Database name. Defaults to `tradenxt`. | `tradenxt_pd_local` | `tradenxt` |

### Required in production specifically

| Variable | Sensitive | Purpose | Dev | Prod |
|---|---|---|---|---|
| `TRUST_PROXY_LIST` | no | Comma-separated IPs/CIDRs whose `X-Forwarded-For` is believed. **Empty means trust nothing**, which is safe but makes every request look like it comes from the proxy — so rate limiting becomes global rather than per-IP. | unset, or `trust-all` | your load balancer's IP/CIDR. Never `trust-all`. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_SECURE` | **yes** (user/pass) | Outbound mail. Currently Zoho India: `smtp.zoho.in:587`, STARTTLS. | unset → stub | real credentials |
| `MAIL_FROM` / `MAIL_FROM_NAME` | no | Sender identity. Name is `TradeNXT™ By ProcurAI Technologies`. | anything | must match the authenticated SMTP mailbox or DKIM fails |

### Optional

| Variable | Sensitive | Purpose | Notes |
|---|---|---|---|
| `MAIL_TRANSPORT` | no | `stub` \| `stub-fail` \| `nodemailer` \| `zeptomail` | Inferred when unset: SMTP creds → nodemailer, Zepto token → zeptomail, neither → stub. `stub-fail` is dev-only and throws on **every** send, OTP included. |
| `ZEPTOMAIL_TOKEN` / `ZEPTOMAIL_API_URL` / `ZEPTOMAIL_FROM_ADDRESS` / `ZEPTOMAIL_FROM_NAME` | **yes** (token) | ZeptoMail HTTP API as an alternative to SMTP. | Fully implemented, not the active path. |
| `TURNSTILE_SECRET` | **yes** | Cloudflare Turnstile captcha. | Unset → captcha auto-passes with a log line. Set it in prod. |
| `TRADENXT_SERVER_URL` / `TRADENXT_SERVICE_TOKEN` | **yes** (token) | Partner backend. | Unreachable or non-2xx → stub fallback. This is the current state. |
| `PORT` | no | HTTP port. Defaults to 3001. | |
| `NODE_ENV` | no | Standard. | |
| `OTP_LENGTH` / `OTP_EXPIRES_IN_SECONDS` | no | OTP shape. Defaults 6 digits / 600s. | |
| `RFQ_START_RATE_PER_EMAIL` / `RFQ_VERIFY_ATTEMPTS` | no | Non-IP rate limit dimensions. | |
| `RATE_LIMIT_RFQ_START_MAX` / `_WINDOW_MS`, `RATE_LIMIT_RFQ_VERIFY_*`, `RATE_LIMIT_CATALOGUE_*` | no | Per-route sliding-window overrides. Defaults 5/15min, 10/15min, 60/1min. | |
| `IDEMPOTENCY_TTL_MS` | no | How long a cached response replays. Default 24h. | |
| `MAIL_QUEUE_TICK_MS` / `_BATCH_SIZE` / `_MAX_ATTEMPTS` / `_STALE_LOCK_MS` | no | Retry worker tuning. | |
| `ADMIN_SESSION_TTL_SECONDS` | no | Admin cookie lifetime. | |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD_HASH` | **yes** | Read by `scripts/seed-admins.ts` only, not by the running service. | Prefer the stdin path; see section 4. |

---

## 4. Deploy contract

**The reverse proxy MUST overwrite `X-Forwarded-For`** with the real client IP — not append to it, overwrite it. The rate limiter and the consent audit both read it. Then name that proxy in `TRUST_PROXY_LIST`. Get this wrong in either direction and you either trust a spoofable header or collapse every buyer into one rate-limit bucket.

**`ADMIN_JWT_SECRET` must be set or the backend will not start.** This is fail-fast by design — a weak default here means forgeable admin sessions. The value currently in the local `.env` was generated on a laptop for development. **Regenerate for production** (`openssl rand -hex 32`) and put it in a real secret manager, not in a file.

**Production Mongo needs a replica set** for TTL indexes to be swept. `rfqOtp`, `idempotencyKeys` and `consentIpAudit` all rely on TTL expiry; on a standalone server rows accumulate forever. Atlas gives you this by default.

**Admin accounts** are seeded with `scripts/seed-admins.ts`. It reads passwords from **stdin only** — never from argv, never from a committed file. Do not commit a password or a hash.

**Frontend build:** `npm run build`, static output in `dist/`. Serve it on the same domain and reverse-proxy `/api` to the backend (the client calls a relative `/api` base, so nothing needs configuring). A separate domain needs a `VITE_API_BASE` variable introduced first — it does not exist yet — plus CORS on the backend, which is not configured. Make sure `VITE_API_STUB` is **not** set in a production build or the storefront silently serves fake RFQ responses.

---

## 5. What is tested end to end, and what is not

### Verified against live Mongo and the real HTTP flow

- **All five Mongo-backed paths.** The rate limiter's aggregation pipeline, the idempotency store's reserve/replay/conflict branches, the consent write with its IP audit split, the admin seeder upsert, and — as of this batch — the mail queue's `insert` / `findActiveByQuoteId` dedupe / atomic `claimDue` / status update. The mail queue was the last one outstanding; it was exercised directly against the live database because the HTTP path cannot reach it (`stub-fail` throws on OTP mail first, so `/rfq/start` fails before a quotation can be enqueued).
- **`markQuoteDelivered`** — confirmed by inspection: quotes advance to `delivered` with `deliveredAt` set.
- **Durable `quoteRef` counter** — the `counter` collection holds `{_id: 'quoteRef', seq: 6}`, matching the last issued ref.
- Full RFQ → OTP → verify → quote → PDF, cold-booted with `dotenv` auto-load.
- Work-email classifier: consumer and disposable domains rejected before any side effect.
- CSRF on admin approve/reject/logout.
- 429 rate limiting on `/rfq/start` and `/admin/login`.
- `X-Forwarded-For` spoofing blocked when the peer is not a declared proxy.

### NOT tested — every one of these is stubbed today

- `tradenxt-server` `GET /catalog/products/public`
- `tradenxt-server` `POST /catalog/pricing/calculate`
- `tradenxt-server` `POST /customers/ensure-lead`
- The service-user JWT for machine-to-machine auth to `tradenxt-server`
- **Real HSN / GST catalogue data.** The 55 products in the xlsx have not been imported anywhere.

A stub-priced line is identifiable: `pricingRuleVersion: 'stub-fallback'`, and the log carries `[tradenxtClient] calculatePricing upstream unreachable`.

---

## 6. What Arin owns going forward

### Blocking for production traffic

1. Set `ADMIN_JWT_SECRET` in every environment — the backend will not boot otherwise.
2. Set `TRUST_PROXY_LIST` to the load balancer's IP/CIDR.
3. Deploy behind a reverse proxy that **overwrites** `X-Forwarded-For`.
4. Seed admin accounts with real passwords via `scripts/seed-admins.ts` (stdin only).

### Backend work owed

**`tradenxt-server` real endpoints** (public catalog, pricing calculate, ensure lead). A plan for these was produced separately and **has five security problems — do not implement it as written**:

1. `jwt.verify` is not pinned to an algorithm — same class of bug as the fix in `03a4c69` here. An unpinned verifier accepts whatever the token claims.
2. The signing secret falls back to `JWT_SECRET`, so a misconfiguration silently reuses another service's key.
3. NoSQL injection via `$regex` in the search parameter.
4. NoSQL injection via `customerId`.
5. A race condition in `ensureLead`.

Fix all five before implementing.

**Manvir schema coordination.** The quote line fields (`brand`, `category`, `categoryId`, `unit`, `packSize`, `packLabel`, `packUom`, `hsnCode`, `description`, `mrp`) are our best guess at what the catalogue will send. Manvir owes the real spec. If it differs, the PDF template and the `tradenxtClient` stub both need updating — they are the only two places that care.

**Catalogue import.** The 55 products in the xlsx are not in any backend. Someone needs to seed them into `tradenxt-server` once its endpoints exist, or directly into Mongo if we bypass the partner backend.

**Shared contracts package.** The frontend and backend each keep their own copy of `api-contracts.ts`. They have already drifted once. Extract to a shared npm package.

### Small follow-ups

- The provisional-pricing warning in the PDF footer should be removed once real HSN data lands. Re-adding the HSN column at that point is a change to `TABLE_COLS` and the two draw functions in `pdfRenderer.ts`, nothing deeper — the field is still carried on the line and still persisted.
- CSRF tokens are accepted only in the `_csrf` body field, not an `X-CSRF-Token` header. Add header support if a scripted admin API is ever needed.
- `jwt.sign` in `adminAuth.ts` relies on jsonwebtoken's implicit HS256 default rather than naming the algorithm. Closes an implicit-default risk, not a live one.
- The admin login 429 returns a JSON body to an HTML form. Deliberate (it matches the buyer-facing 429 shape) but it looks wrong in a browser.
- `safe()` in `pdfRenderer.ts` strips to Latin-1, so any real catalogue copy containing typographic punctuation (`— – ' ' " "`) will render as `?`. Worth transliterating to ASCII inside `safe()` before real product descriptions arrive.
- The OTP row is written before the mail send is confirmed on the consent path. This is **deliberate** — Task 5 requires the consent audit to be written before any downstream work, for compliance. Same shape as the bug fixed in `b2822f7` but the opposite intent. Only revisit if the compliance approach changes.

### Documentation

- Update `README` once deployed.
- Keep `CLAUDE.md` current as the project evolves.

---

## 7. Where things live

| What | Where |
|---|---|
| Backend | this repo, `main` branch (unpushed commits ahead of `origin/main`) |
| Frontend | `eshop-frontend-v2/` locally — waiting on Pranshu granting push access to the `eshop` repo |
| Frontend patch (our two commits) | sent to Arin as `arin-frontend-fixes.patch`, already applied |
| Deploy steps | `DEPLOY-BRIEF.md` at the repo root — tracked, so it comes with the clone |
| This document | `docs/ARIN-HANDOFF.md` |
| Project primer | `CLAUDE.md` at the repo root |
| Shared date formatting | `src/services/date.ts` — use it for any user-facing date |
| Architecture detail | `docs/HANDOFF-Package-A-B.md` |
| Contributor git workflow | `docs/REBASE-PLAYBOOK.md` |

For any specific commit, the git log message carries the reasoning: why the change was made, what broke without it, and what was deliberately left alone. `git log --format=full <sha>` is usually faster than asking.
