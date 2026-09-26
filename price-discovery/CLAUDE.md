\# CLAUDE.md — Context for Claude Code sessions



\## What this repo is



Backend service for \*\*TradeNXT Price Discovery Portal\*\* — an anonymous B2B RFQ (Request for Quotation) flow. Buyers browse a \*\*priceless\*\* catalogue, submit an RFQ, verify their work email via OTP, and receive a PDF quotation by email.



The frontend lives in a separate repo (`eshop`, React + Vite + TypeScript strict, hand-written CSS with design tokens, no framework). This repo is the Node.js/Express backend.



\## Core principle — PRICE CONFIDENTIALITY



\*\*Exact prices NEVER appear in any HTTP response body.\*\* Prices leave the server only as a PDF attachment on the confirmation email after OTP verification.



\- `Product` type has NO price field. This is a compile-time guarantee, not a policy.

\- No `/price-range`, no band UI, no "from ₹X" pills. The price explorer feature was killed by leadership.

\- Buyers enter delivery \*\*state + pincode\*\* upfront (persistent, localStorage on frontend). Used to freeze `zoneId` on the quote at issue time.



When writing code: if you're tempted to add a `price` field to any HTTP-exposed type, stop. That's the invariant.



\### Carve-out — authenticated admin endpoints

The "no prices in HTTP response bodies" invariant applies to \*\*buyer-facing endpoints only\*\*: `/catalogue`, `/rfq/start`, `/rfq/verify`, and anything served publicly.

Authenticated admin endpoints (`/admin/*`, behind the admin JWT) \*\*MAY\*\* render prices — admin review of quotes is impossible otherwise. Conditions, all mandatory:

\- Admin routes MUST NOT be reachable without a valid admin JWT

\- Admin routes MUST NOT cache-leak prices via CDN

\- Admin routes MUST NOT be linked to from any buyer-facing page

The `Product` type still has NO price field at compile time. Prices exist only on frozen quote records, which admin controllers can read.





\## Stack



\- Node.js + Express, TypeScript strict

\- MongoDB via Mongoose (owns 3 collections: `rfqOtp`, `rfqQuote`, `lead`)

\- pdf-lib for direct-draw PDF generation (no Puppeteer)

\- Nodemailer for mail (Zoho India `smtp.zoho.in:587` STARTTLS; ZeptoMail HTTP API also implemented, switch via `MAIL_TRANSPORT`)

\- Cloudflare Turnstile for captcha

\- Runs in stub mode with no creds (mailer logs OTP to console, captcha auto-passes, mock catalogue)



\## What we DON'T own — external dependencies



We are a \*\*thin orchestrator\*\* on top of `tradenxt-server`. We NEVER query MongoDB for products/pricing/customers directly. We call `tradenxt-server` via HTTP:



\- `GET /catalog/products/public` — catalogue (no prices, categories bundled in) — \*\*maintainer building\*\*

\- `POST /catalog/pricing/calculate` — bulk pricing with GST — \*\*maintainer building\*\*

\- `POST /customers/ensure-lead` — idempotent lead upsert by email — \*\*maintainer building\*\*

\- Auth: Bearer JWT, dedicated service user — \*\*maintainer providing creds\*\*



Until these ship, `src/services/tradenxtClient.ts` returns stub data when the `TRADENXT\_SERVER\_URL` upstream is unreachable or answers non-2xx — it logs a warning and continues, so the RFQ flow completes end-to-end without the maintainer's endpoints being live. The stub is a dev/outage fallback, never a pricing source; stub-priced lines carry `pricingRuleVersion: 'stub-fallback'` so they are identifiable on the quote.



\## Repo structure



tradenxt-price-discovery/

├── shared/api-contracts.ts # Source of truth for all HTTP shapes

├── src/

│ ├── index.ts # Entry, Windows pathToFileURL fix

│ ├── config.ts

│ ├── routes.ts

│ ├── controllers/ # catalogueController, rfqController

│ ├── services/

│ │ ├── otpService.ts

│ │ ├── mailer.ts # Dispatches on MAIL_TRANSPORT: stub | stub-fail | nodemailer | zeptomail

│ │ ├── pdfRenderer.ts # pdf-lib direct draw

│ │ ├── quoteOrchestrator.ts # customer → zone → pricing → gate → freeze

│ │ ├── zoneResolver.ts # pincode → zoneId, frozen on quote

│ │ ├── tradenxtClient.ts # HTTP client for tradenxt-server (stub fallback when upstream is down)

│ │ ├── captcha.ts # Turnstile

│ │ └── rateLimit.ts # Per-email / per-rfqId dimensions over the shared store

│ ├── middleware/

│ │ ├── errorHandler.ts

│ │ └── idempotency.ts

│ └── db/

│ ├── mongo.ts

│ └── collections.ts

├── tests/pdf-state.ts # PDF renders correctly with state + pincode

└── docs/HANDOFF-Package-A-B.md # Canonical handoff doc





\## Current state



\*\*Done and verified:\*\*

\- Routes: `/health`, `/catalogue`, `/rfq/start`, `/rfq/verify`

\- pdf-lib renderer, end-to-end tested, shows "Delivery: State, Pincode"

\- Quote orchestrator: customer → zone resolve → pricing → gate → freeze

\- Zone resolver (pincode → zoneId)

\- Shared contracts: `INDIAN\_STATES\_AND\_UTS`, `IndianState`, `deliveryState` on `RfqStartRequest`

\- `deliveryState` propagates: payload → orchestrator → frozen quote → PDF

\- `PricedQuoteLine.pricingRuleVersion` plumbed at type level (waiting on tradenxt-server to send real version)

\- Full stub mode: no creds needed to run

\- Idempotency + rate limiting are Mongo-backed and production-ready (Package A landed; both verified against a live database)



\*\*Handed to backend dev (external, not you):\*\*

\- \*\*Package A:\*\* Mongoose collections (rfqOtp, rfqQuote, lead), replace in-memory stores

\- \*\*Package B:\*\* Admin panel — server-rendered views, separate JWT, approve/reject with double-click safety



\*\*Handed to Arin (frontend dev, external, not you):\*\*

\- State + pincode delivery-location cleanup on frontend

\- Rename `PincodeExplorer` / `PriceExplorerContext` → `DeliveryLocation\*`

\- Strip band-display UI

\- Fix contract drifts on his copy: `expiresInSec` → `otpExpiresIn`, `ApiError.code` → `ApiError.error`



\## Tasks Claude Code should do



Highest priority, in order:



\### ~~1. Wire Nodemailer transport in `src/services/mailer.ts`~~ — DONE

\- `mailer.ts` now dispatches on `MAIL\_TRANSPORT`: `stub` | `stub-fail` | `nodemailer` | `zeptomail`

\- NOTE: there is no `sendMail()` in this repo and never was — the real exports are `sendOtpMail` and `sendQuotationMail`. Both signatures are unchanged; the transport switch sits underneath them

\- ZeptoMail was already implemented (HTTP API), not a stub — it moved behind the same dispatch rather than being replaced

\- Transport is inferred when `MAIL\_TRANSPORT` is unset: SMTP creds → nodemailer, Zepto token → zeptomail, neither → stub. A transport named without its creds degrades to stub with a warning

\- Stub mode writes the quotation PDF to `os.tmpdir()` (not `/tmp` — this is a Windows box) and still logs the OTP

\- ⚠️ Not yet verified against a live SMTP server — needs a Gmail App Password in `.env`



\### ~~2. Build mail retry queue (Gap #3)~~ — DONE

\- `src/services/mailQueue.ts`. Collection name registered as `Collections.mailQueue`

\- `deliverQuote` returns `{delivered: boolean}` instead of throwing on send failure — it enqueues and the buyer is told the quotation is on its way. Verify still responds `status: 'sent'`, only the message wording changes, so `shared/api-contracts.ts` is untouched

\- Schedule: enqueue → 1min → 5min → 15min → 1hr → 6hr → dead. `attempts` counts worker attempts only; the inline failure that created the job is not one

\- Idempotency: `attempts` is charged at claim time, so a crash mid-send burns the attempt instead of looping. Jobs stuck in `sending` >2min return to `pending`. Enqueue is deduplicated per `quoteId` so an admin re-approving a held quote can't double-mail

\- Storage is behind `MailQueueStore`; `InMemoryMailQueueStore` is the scaffold. Package A swaps in Mongo — each method's docstring names the query it becomes. `claimDue` MUST be a single `findOneAndUpdate`, or two workers will double-send

\- OTP mail is deliberately NOT queued — a code retried 5min later has already expired. Those failures still throw

\- Tests: `npm run test:mail-queue` (16 checks, injected clock, no wall-clock waiting)

\- STILL TODO: `/admin/mail-queue` review UI — Package B



\### ~~3. Persistent idempotency middleware (Gap #2)~~ — DONE

\- `src/services/idempotencyStore.ts` + rewritten `src/middleware/idempotency.ts`. Collection registered as `Collections.idempotencyKeys`

\- Four branches: new key runs the handler; same key + same body replays the cached status and body; same key + same body still running → 409 `IDEMPOTENCY_REQUEST_IN_PROGRESS`; same key + different body → 409 `IDEMPOTENCY_KEY_CONFLICT`

\- Only 2xx is cached. A non-2xx releases the reservation so the same key is retryable — otherwise a validation error strands the buyer on a 409 for 24h

\- ⚠️ `shared/api-contracts.ts` WAS CHANGED (additive only — Arin needs to pull): two new `ErrorCodes` (`IDEMPOTENCY\_KEY\_CONFLICT`, `IDEMPOTENCY\_REQUEST\_IN\_PROGRESS`; the old unused `IDEMPOTENCY\_CONFLICT` is kept and marked deprecated) and `RfqVerifyRequest.idempotencyKey?: string`

\- `/rfq/verify` uses `optionalIdempotencyGuard` — `RfqVerifyRequest` had no key, so requiring one would have rejected every current frontend request. Missing key = pass through, undeduplicated. Swap to `idempotencyGuard` once Arin sends one

\- `idempotencyGuard`'s signature is unchanged (plain Express RequestHandler, mounted in routes.ts)

\- Request hash is SHA-256 over a recursively key-sorted canonicalization, so JSON key order does not matter; `idempotencyKey` itself is excluded from the hash

\- `IdempotencyStore` exposes `getByKey` / `list` for the Package B admin panel. `MongoIdempotencyStore` is a stub that THROWS on every method — wiring it in half-done fails loudly instead of silently dropping idempotency

\- Package A: unique index on `key`, TTL index on `expiresAt` with `expireAfterSeconds: 0`. `reserve` MUST be insert-and-catch-11000, never find-then-insert, or concurrent duplicates both win

\- Tests: `npm run test:idempotency` (19 checks, real Express app on an ephemeral port)



\### ~~4. Persistent rate limiter, sliding window (Gap #1)~~ — DONE

\- `src/services/rateLimitStore.ts` (interface + in-memory), `src/db/stores/mongoRateLimitStore.ts`, `src/middleware/rateLimit.ts`. The in-memory Map is gone

\- \*\*Sliding\*\*, not fixed window — a fixed window lets a caller spend two full allowances either side of a boundary. The bucket stores hit timestamps and counts those still in window

\- Per-IP, per-route. Key `ip:<addr>:<route>`, so routes are isolated. Defaults 5/15min `/rfq/start`, 10/15min `/rfq/verify`, 60/1min `/catalogue`; env overrides `RATE\_LIMIT\_*\_MAX` / `\_WINDOW\_MS`. `/health` is deliberately unlimited

\- Over limit → 429 `RATE\_LIMIT\_EXCEEDED` + `retryAfter` body field + matching `Retry-After` header (floored at 1s)

\- ⚠️ `shared/api-contracts.ts` CHANGED (additive — Arin must pull): `ErrorCodes.RATE\_LIMIT\_EXCEEDED` and the `RateLimitError` body type

\- Only SERVED requests are recorded. Counting rejected ones would let a client that retries early extend its own lockout, making `Retry-After` a lie

\- \*\*Option A chosen\*\* (store interface) over Arin's inline `mongoStatus.connected` gate. Reason: fail-open is only testable if a failing backend can be injected

\- Fail-open preserved — store outage logs a warning and calls `next()`, never 500s the buyer

\- `services/rateLimit.ts` keeps the two non-IP dimensions (per-email OTP requests, per-rfqId OTP attempts) on the same store

\- Tests: `npm run test:rate-limit` (19 checks). ⚠️ Mongo path is NOT runtime-verified — no instance available; suites exercise the in-memory store



\### ~~7. Work-email validation (light strictness)~~ — DONE

\- `src/services/workEmailValidator.ts` — `classify(email)` returns `work` | `consumer` | `disposable` | `invalid`, over the existing `consumerEmailDomains` data

\- Called from `/rfq/start` before ANY side effect: before the rate-limit spend, the captcha call, the consent audit row and the OTP. An address we will not serve causes no write and no send

\- Consumer or disposable → 400 `WORK\_EMAIL\_REQUIRED`. Malformed → 400 `INVALID\_EMAIL`. Keeping those distinct matters: a typo must not tell the buyer to change email provider

\- ⚠️ `shared/api-contracts.ts` CHANGED (additive — Arin must pull): `ErrorCodes.INVALID\_EMAIL` and `ErrorCodes.WORK\_EMAIL\_REQUIRED`. Neither existed; both were grepped for first

\- `zoho.com` / `zohomail.com` block as consumer per Nildari Sir. Both were already in the consumer list, so no data change was needed. Businesses hosting mail on Zoho use their own domain and are unaffected

\- \*\*Light\*\* strictness means two named categories are refused and everything else is accepted — no MX lookup, no TLD policy. A false rejection costs a customer; a false acceptance costs one admin glance

\- Tests: `npm run test:work-email` (13 checks)



\### ~~5. Consent audit trail (Gap #6)~~ — DONE

\- Landed in the commit \*\*“Add consent audit trail (gap #6)”\*\* (`git log --grep 'consent audit trail'`). A commit cannot contain its own hash, so it is referenced by subject

\- `src/services/consentAudit.ts` — pure `buildConsentAudit(req, now?)` plus `CONSENT\_VERSION = 'v1-2026-01'`, declared once and never inlined. Bump it whenever the consent copy on the frontend changes

\- Five required fields on `lead`: `consentGiven`, `consentedAt` (server clock, never from the client), `consentIp`, `consentUserAgent`, `consentVersion`. Required with empty string allowed, so every audit row is shape-complete. These replace the old `consent` / `consentTimestamp` pair; pre-task-5 lead docs backfill on that buyer's next `/rfq/start`

\- ⚠️ `shared/api-contracts.ts` CHANGED — `RfqStartRequest.consent` narrowed from `boolean` to literal `true`. Type narrowing, not a rename; nothing passed literal `false`. `ErrorCodes.CONSENT\_REQUIRED` ALREADY EXISTED and was not duplicated

\- Consent is checked before ANY downstream work — no rate-limit spend, no captcha call, no lead row, no OTP

\- \*\*IP helper extracted\*\*: `src/http/clientIp.ts`, now used by both the controller and the rate-limit middleware. The two copies had already drifted — the controller's lacked the empty-`X-Forwarded-For` guard, so an empty header produced `''` instead of the socket address

\- Fail-open does NOT apply here. Consent is a correctness gate: if the lead write throws, the request fails

\- The upsert gained an 11000 catch-and-retry — two first-time submissions from the same email could race against the unique index on `email`

\- `leadService` gained a test seam (`setLeadWriter` / `resetLeadWriter`) mirroring `setQuoteStatusUpdater`. It swaps the SINK, not the write path — there is still exactly one place that builds the upsert

\- ⚠️ The record holds LATEST consent, not a history of every consent event. A returning buyer's new consent overwrites the previous row. If per-submission history is ever required, that is an append-only collection, not more fields on `lead`

\- PRIVACY / RETENTION: the raw consent IP is NOT on `lead`. It lives in `consentIpAudit`, TTL-swept after 90 days (`expireAfterSeconds: 7776000` on `consentedAt`). Mongo has no per-field TTL, so keeping it on the lead would have meant expiring the whole lead — and a scheduled unset job was rejected as an unnecessary moving part. `lead.ipHash` stays permanently

\- If policy shifts to hash-only: drop the `consentIpAudit` collection and its writer. No lead schema change, no migration needed

\- Tests: `npm run test:consent` (12 checks)



\### 4. Wire real `tradenxtClient.ts` shapes when maintainer's endpoints land

\- The stub fallback became deliberate in `ac6ccc4`. Stub-priced lines carry `pricingRuleVersion: 'stub-fallback'`, so a stub-priced quote is identifiable in `rfqQuote` later

\- When maintainer sends real endpoint responses, map them to our contract shapes in `shared/api-contracts.ts`

\- Keep the stub fallback — it fires whenever the `TRADENXT\_SERVER\_URL` upstream is unreachable or answers non-2xx, not only when the var is unset. (This line previously named `TRADENXT\_BASE\_URL`, which does not exist in `src/config.ts`.)


\## Git workflow for contributors

\- Always branch off `origin/main`. NEVER work from a folder copy — `git fetch origin && git checkout -b feat/xxx origin/main`

\- Never create orphan histories. A branch with no merge base against `main` cannot be reviewed as a diff and cannot be merged without clobbering work; it has to be redone as a real branch

\- Rebase onto latest `main` before pushing a PR. Do NOT merge `main` into a feature branch — rebasing keeps history linear

\- Push rebased branches with `git push --force-with-lease`, never bare `--force`. force-with-lease aborts if someone else has pushed since you last fetched; bare force silently discards their work

\- PRs against `main` only. Direct pushes to `main` are for hotfixes, by the maintainer (Sarthak); generally not anyone else

\- If a merge conflict lands in `shared/api-contracts.ts`, `mailer.ts`, `mailQueue.ts`, `idempotencyStore.ts` or `config.ts`, treat it as a DESIGN conflict, not a text conflict. Two people solved the same problem differently. Ask before resolving — do not pick a side silently



\## Rules — do NOT do these things



\- ❌ Do NOT add a `price` field to `Product` or any HTTP-exposed type

\- ❌ Do NOT query MongoDB directly for products, pricing, customers — always via `tradenxtClient`

\- ❌ Do NOT add band UI, price ranges, or "from ₹X" pills anywhere

\- ❌ Do NOT change the `sendOtpMail()` / `sendQuotationMail()` signatures — the controller, the orchestrator and the retry queue all depend on them (CLAUDE.md used to call this `sendMail()`; no such function exists)

\- ❌ Do NOT touch `shared/api-contracts.ts` without noting it in the PR — frontend has a copy that will drift

\- ❌ Do NOT commit `.env` (only `.env.example`)

\- ❌ Do NOT install ORMs other than Mongoose, CSS frameworks, or component libraries — repo is deliberately minimal



\## Operational gaps to keep in mind



1\. ~~RFQ rate limiting~~ — done, sliding window on Mongo. Redis still preferable at scale (atomic INCR/EXPIRE, no document growth)

2\. ~~Idempotency~~ — done, `src/services/idempotencyStore.ts`. `MongoIdempotencyStore` is live and verified against a real database; the in-memory store is the test seam

3\. ~~Mail-send retry~~ — done, `src/services/mailQueue.ts`. Admin review UI still owed (Package B)

4\. Pricing-rule versioning (plumbed, waiting on tradenxt-server)

5\. GST/tax handling (computed by tradenxt-server, frozen on quote — done at contract level)

(Gap #6, lead-data consent, is closed — see task 5 above.)




\## Deferred work / captured for later

**See `docs/ARIN-HANDOFF.md` for the full Arin punch list** — deployment configuration, the `tradenxt-server` integration and the frontend are owned there, not here.

Parking lot. Nothing here is in progress — it is written down so it is not forgotten, and so task-picking stays transparent. Do NOT start any of these without being asked.

\### Gap #6.1 — per-submission consent history

Append-only `consentEvent` collection for per-submission consent history. The current `lead` holds latest-only; a returning buyer overwrites the earlier audit. Deferred until the legal-review milestone.



\### ~~⚠️ Staging verification required — Mongo paths never runtime-verified~~ — CLOSED

All five Mongo-backed paths have now been exercised against a live database. Kept here as a record of what was checked, not as outstanding work.

\- `MongoRateLimitStore` — the aggregation pipeline (`$filter` / `$concatArrays` / `$slice` inside `$set`) runs. This was the highest-risk of the five because it fails at request time, not at startup

\- `MongoIdempotencyStore` — `insertOne` + 11000 catch; all four branches (new / replay / in-progress / conflict) exercised

\- `MongoMailQueueStore` — `insert`, `findActiveByQuoteId` dedupe, atomic `claimDue` honouring the backoff, and the status update. **This was the last one outstanding.** The HTTP flow cannot reach it — `stub-fail` throws on OTP mail, so `/rfq/start` fails before a quotation can be enqueued — so it was driven directly against the live database instead

\- `markQuoteDelivered` — quotes advance to `delivered` with `deliveredAt` set

\- `scripts/seed-admins.ts` — salesops / techops upsert

Also confirmed live: the durable `quoteRef` counter (`counter` collection, `{_id: 'quoteRef', seq: N}`) tracks the last issued ref, which is the fix from `e4d3160` doing its job across restarts.

⚠️ Still true: this was a **local** Mongo, not Atlas. A replica set is required in production or the TTL indexes on `rfqOtp`, `idempotencyKeys` and `consentIpAudit` are never swept.



\### PDF polish — Nildari Sir's 5 asks

\- TradeNXT™ trademark — still owed on the document itself (the mail sender name already carries it)

\- ~~Item description~~ — added in `effccc6`, then **removed from the template** in `ac10574`. The field is still carried and persisted; it is not drawn because every value available today is stub placeholder text. Re-enable when real catalogue copy arrives

\- ~~Richer line items~~ — done in `effccc6`: brand, category, categoryId, unit, packSize, packLabel, packUom, hsnCode, description, mrp. ⚠️ These are our **guess** at the schema. Manvir still owes the real spec; if it differs, `pdfRenderer.ts` and the `tradenxtClient` stub are the only two places that change

\- TradeNXT logo in header — still owed

\- CTA at the bottom — still owed

\### PDF cosmetics

\- Fix "TradeNXT/TradeNXT" duplication in the header

\- ~~Item row layout cramps on long product names~~ — addressed in `ac10574`: dropping the HSN column gave the product column 128 → 165pt, and widths are now measured against the real fonts rather than eyeballed

\- `safe()` in `pdfRenderer.ts` strips to Latin-1, so typographic punctuation renders as a literal `?` on the page. Harmless today because the stub strings use plain hyphens, but real catalogue copy will hit it. Transliterate to ASCII inside `safe()` rather than policing every input string

\### Package B security hardening

\- ~~Rate limit on `/admin/login`~~, ~~`jwt.verify` algorithm pin~~, ~~CSRF tokens on admin forms~~ — all three done in task 6

\- The login 429 returns a JSON body to an HTML form. That was deliberate — the spec said not to diverge from the buyer 429 shape — but it looks wrong in a browser. Package B UX polish, not urgent

\- `jwt.sign` at `adminAuth.ts:50` relies on jsonwebtoken's implicit HS256 default rather than naming the algorithm. Make it explicit in a housekeeping commit. Not urgent: it closes an implicit-default risk, not a live one

\### Work-email lists — vendor a maintained dataset

Task 7 shipped using `src/data/consumerEmailDomains.ts` as-is: 338 consumer + 367 disposable, every entry a real provider, none invented. Disposable domains rotate weekly, so the list is stale by design. Vendor a maintained dataset (e.g. `disposable-email-domains`) when someone slips through; the classifier does not care how long the lists are.


\### Recently landed — context for whoever picks this up next

Not outstanding work; recorded so nobody re-investigates a solved problem.

\- `7834170` — `TRUST_PROXY_LIST` closes X-Forwarded-For spoofing. Empty means trust nothing. **Must name the load balancer in production** or per-IP rate limiting collapses into one global bucket

\- `9058edb` — `.env` auto-loads via `dotenv/config`. The `set -a; source .env` prefix is gone; injected environment still takes precedence

\- `e4d3160` — `quoteRef` comes from a durable atomic Mongo counter, not an in-process one that reset on restart

\- `963011d` — OTPs are bcrypt-hashed at rest

\- `b2822f7` — OTP mail is sent before the `rfqOtp` row is written, so a failed send leaves no orphan row. ⚠️ The consent path deliberately does the opposite (write first) because Task 5 requires the audit before any downstream work. Same shape, opposite intent — do not 'fix' one to match the other

\- `6af8a4b` — admin login accepts username or email

\- `7b92fb9` — the backend refuses to boot without `ADMIN_JWT_SECRET`

\- `4b45a45` → `ac10574` — the PDF became a ten-column tax invoice, then went back to nine columns without HSN. Printing `00000000` as an HSN code on a document that looks statutory was worse than not showing the column at all

\- `9f3436c`, `efb5650` — dates render in `Asia/Kolkata` on both the PDF and the admin panel, via the shared helper in `src/services/date.ts`. Stored timestamps stay UTC. **Use that helper for any new user-facing date** — `toLocaleString` without a `timeZone` follows the process clock, which is UTC on every deployment

\### Post-launch

\- Pricing-rule versioning displayed in the admin UI

\- Analytics: RFQ → OTP → PDF-open funnel

\- ZeptoMail migration when volume grows

\- Consolidate the frontend and backend copies of `shared/api-contracts.ts`



\## When in doubt



\- Read `docs/HANDOFF-Package-A-B.md` for full architectural context

\- Read `shared/api-contracts.ts` for the source of truth on types

\- Ask the user before touching anything under the "do NOT" list



