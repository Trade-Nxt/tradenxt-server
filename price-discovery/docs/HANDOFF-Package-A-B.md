# Backend Handoff — TradeNXT Price Discovery Portal
### Package A (Mongoose Day) + Package B (Admin Review Panel)

---

## Read this first

You're picking up two packages of work on a service that's mostly built. The scaffold runs end-to-end in "stub mode" today (no real database, no real email, no real captcha) — your job is to make it real for Mongo and add the admin panel that governs the `hold` release path.

**Order:** Package A first, then Package B (B needs A's `rfqQuote` collection).

**What you're NOT doing:** you're not building the pricing engine, not touching the catalogue, not writing the PDF renderer, not wiring Zoho, not fixing tradenxt-server. All of that either exists or is owned by someone else.

Read the "Architecture" and "Ownership boundary" sections carefully before writing any code. The architecture has one hard rule that constrains almost every decision, and violating it means the whole design collapses.

---

## 1. The project in one paragraph

TradeNXT is a B2B trade platform. This service — **tradenxt-price-discovery** — powers a public catalogue at `tradenxt.in/e-shop` where anonymous buyers browse products (no prices shown), build an enquiry ("cart"), submit a Request for Quotation with their delivery pincode and work email, verify the email via a one-time password, and receive a fully-priced PDF quotation by email. The service captures the lead, decides whether the quote goes out automatically or needs human review, and delivers or queues accordingly.

**The core constraint:** exact prices never appear in any HTTP response body, at any point in the flow. Prices only leave the server as a PDF attachment on the confirmation email, after the buyer has verified their work email. This isn't a policy — it's a type-level guarantee. The `Product` type has no `price` field. If someone adds one, the whole design is broken.

---

## 2. Architecture

```
Anonymous buyer (tradenxt.in/e-shop)
   │
   ▼
tradenxt-platform  (proxies /api/v1/pd/* → price-discovery)
   │
   ▼
tradenxt-price-discovery  ← YOUR SERVICE
   │  handles: OTP, captcha, rate limit, idempotency,
   │           lead capture, RFQ persistence, PDF render, mail
   │
   ▼ (HTTP, service-to-service JWT)
tradenxt-server  (existing, JavaScript)
   │  owns: Product, Category, PriceList, Customer, Order,
   │        PricingEngine (multi-tier + volume discounts + GST)
   │
   ▼
MongoDB (shared instance, separate collections)
```

**Repo topology** (multi-repo, not monorepo):

| Repo | Language | Role |
|---|---|---|
| `tradenxt-server` | JavaScript | Backend: products, pricing, customers |
| `tradenxt-platform` | TypeScript | B2B SaaS frontend — hosts `/e-shop` |
| **`tradenxt-price-discovery`** | **TypeScript** | **This project** |
| Various other frontends | TypeScript | Not your concern |

**Your service runs as an Express router**, either standalone in dev (`npm run dev`) or mounted inside tradenxt-platform at `/api/v1/pd/*` in production. The entry point `src/index.ts` handles both modes.

---

## 3. Ownership boundary (this is the hard rule)

**price-discovery NEVER reads product, category, price, or customer data from Mongo directly. All of that lives in tradenxt-server and is accessed via HTTP through `services/tradenxtClient.ts`.**

This one rule is why the architecture works:

- tradenxt-server can evolve its schema — add fields, rename fields, restructure — without breaking us
- pricing logic lives in exactly one place, so quotes are guaranteed consistent across the platform
- our service stays small (thin coordinator, not a copy of the pricing engine)

**Collections owned by price-discovery** (these are yours to model and read/write directly):

| Collection | Purpose |
|---|---|
| `rfqOtp` | Short-lived OTP records |
| `rfqQuote` | Frozen priced quotes — the source of truth for every PDF |
| `lead` | Consent + contact audit trail from every RFQ submission |

**Collections you MUST NOT touch directly** (belong to tradenxt-server, read via `tradenxtClient`):

- `productMaster`, `rateMaster`
- `Category`, `PriceList`
- `Customer`, `Order`
- Anything the PricingEngine reads

If you find yourself writing `db.collection('productMaster').find(...)` inside price-discovery, stop. Route the call through `tradenxtClient.fetchProducts()` instead.

---

## 4. The buyer journey

Five stages, mapped to what happens where:

| Stage | Where it lives | Status |
|---|---|---|
| 1. Enter delivery location (state + pincode) | frontend (persistent input above catalogue) | ✅ built by Arin, saved to localStorage |
| 2. Browse catalogue (no prices at all — leadership decision, exact prices only in emailed PDF) | frontend (Catalogue.tsx) | ✅ built, live in stub |
| 3. Add items to enquiry (cart) | frontend (CartContext) | ✅ built |
| 4. Submit RFQ + captcha + consent (state + pincode pre-filled from step 1) | frontend → `/rfq/start` | ✅ wired |
| 5. Receive + enter OTP → get PDF quotation with exact prices by email | frontend → `/rfq/verify`, backend orchestrator + PDF + mailer | ✅ wired end-to-end |

The `hold` release path (large-value quotes) diverges at stage 6: instead of auto-delivery, the quote sits in an admin queue. **This is what Package B builds.**

---

## 5. What's already built

### Backend scaffold

```
tradenxt-price-discovery/
├── shared/
│   └── api-contracts.ts        Types shared with frontend
└── backend/
    ├── .env.example
    ├── package.json            express, pdf-lib (mongoose to be added by you)
    ├── tsconfig.json           strict mode
    └── src/
        ├── index.ts            Express router + standalone dev server
        ├── config.ts           Typed env vars + isRealMode flags
        ├── routes.ts           All routes in one place
        ├── controllers/
        │   ├── catalogueController.ts   Proxies /catalog/products/public
        │   └── rfqController.ts         /rfq/start + /rfq/verify
        ├── services/
        │   ├── tradenxtClient.ts        HTTP wrapper for tradenxt-server
        │   ├── quoteOrchestrator.ts     runQuoteOrchestrator + deliverQuote
        │   ├── pdfRenderer.ts           pdf-lib direct-draw quotation PDF
        │   ├── mailer.ts                Zoho ZeptoMail + stub mode
        │   ├── captcha.ts               Cloudflare Turnstile + stub mode
        │   ├── otpService.ts            OTP generate + verify (in-memory)
        │   ├── rateLimit.ts             Hourly buckets (in-memory)
        │   └── zoneResolver.ts          Pincode → zoneId (audit only)
        ├── db/
        │   ├── mongo.ts                 Connection placeholder ← YOU FILL THIS
        │   └── collections.ts           Collection names (3 collections)
        └── middleware/
            ├── errorHandler.ts
            └── idempotency.ts           10-min cache (in-memory)
```

**Stub mode:** without `ZEPTOMAIL_TOKEN`, `TURNSTILE_SECRET`, or `MONGO_URI` set, everything runs against in-memory stores. The mailer logs OTPs and would-send PDF details to the terminal. Captcha auto-passes. Catalogue returns mock data. This is enough to demo the whole buyer flow end-to-end without any credentials.

Your job in Package A is to swap the in-memory stores for real Mongo while keeping stub mode functional (so the frontend team can still develop against a credential-less setup).

### API contracts (`shared/api-contracts.ts`)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/catalogue` | Proxies tradenxt-server catalog |
| `POST` | `/rfq/start` | Body: RFQ + captcha + consent + idempotency key → OTP sent |
| `POST` | `/rfq/verify` | Body: rfqId + code → orchestrator runs, quote sent or held |

Public paths become `/api/v1/pd/*` behind tradenxt-platform. The service itself has no prefix.

### What runs today end-to-end

1. Buyer submits RFQ → controller validates → captcha → rate limit → OTP created (in-memory) → OTP email logged
2. Buyer submits OTP → verified → orchestrator runs: ensures customer, resolves zone, calls tradenxt-server pricing, decides auto/hold
3. If **auto** → `deliverQuote(quote)` renders PDF and emails it (logged in stub mode)
4. If **hold** → response says "under review" but nobody reviews it yet (Package B fixes this)

Verified with real pdf-lib rendering — sample PDF exists in the outputs folder and looks production-ready.

---

## 6. Locked decisions (do not change without asking)

| Decision | Value | Why |
|---|---|---|
| Backend language | TypeScript strict | Shared contracts with frontend |
| DB library | Mongoose | Team convention |
| Backend repo | `tradenxt-price-discovery` (new) | Isolation from main backend |
| Frontend location | `tradenxt-platform/e-shop/` served at `/e-shop` | Colleague chose |
| Mail | Zoho ZeptoMail | Deliberately not tradenxt-server's AWS SES (isolation) |
| Captcha | Cloudflare Turnstile | Free, privacy-friendly |
| PDF | pdf-lib direct-draw | Puppeteer flagged as too heavy in review |
| GST location | tradenxt-server PricingEngine, per line | PDF renderer stays a pure view |
| Admin auth | Separate JWT (NOT tradenxt-platform session) | Isolation of concerns |
| Pricing source | tradenxt-server via HTTP | Single source of truth, no drift |
| Quote freezing | Prices frozen on issue | Past PDFs must not change if rates update |
| Price explorer refresh | Nightly cache | Fast, no live pricing per anonymous visitor |

---

## 7. Six operational gaps (background)

The v2 architecture review flagged six operational concerns. Each is either solved, partially solved, or explicitly deferred:

| # | Gap | Where handled | Status |
|---|---|---|---|
| 1 | Rate limiting | `services/rateLimit.ts` | ✅ in-memory (you'll persist in A) |
| 2 | Idempotency | `middleware/idempotency.ts` | ✅ in-memory (you'll persist in A) |
| 3 | Mail-send retry | `services/mailer.ts` | 🚧 not scaffolded — accepted risk for MVP |
| 4 | Pricing-rule versioning | `services/quoteOrchestrator.ts` | ✅ `pricingRuleVersion` stored per line |
| 5 | GST/tax handling | tradenxt-server PricingEngine | ✅ per-line on our quote |
| 6 | Lead-data consent | `controllers/rfqController.ts` | ⚠️ consent check ✅ but lead row is **NOT persisted** — you fix in A |

Gap #3 (mail retry queue) is deferred but became a real issue after PDF delivery was wired — if send fails on the auto path, the OTP is already consumed and the user gets a 500 with no recourse. Not your problem for these two packages, but worth knowing.

---

# PACKAGE A: Mongoose day

**Goal:** replace all in-memory stores with real Mongo-backed persistence, wire the missing `lead` write, and persist `rfqQuote` records so Package B has something to review.

---

## A.1 Set up Mongoose connection

**File:** `src/db/mongo.ts`

Currently a placeholder. Wire `mongoose.connect(config.mongo.uri)`, export a health status, and call it from `src/index.ts` on startup (before the app listens).

Env vars already exist in `config.ts`: `config.mongo.uri` and `config.mongo.db`.

**Requirements:**
- Fail-fast on startup if Mongo is unreachable and `NODE_ENV=production`
- In development, log a warning and continue in stub mode (so the frontend team can still run without a local Mongo)
- Graceful shutdown on SIGTERM

---

## A.2 Model the 4 collections

Create `src/db/models/` and one file per collection.

### `rfqOtp` — short-lived, auto-expiring

```ts
{
  _id: string,           // rfqId (UUID) — client refers to this
  code: string,          // 6-digit OTP
  email: string,         // buyer's email, indexed
  payload: RfqStartRequest,  // full submission — needed post-verify for orchestrator
  used: boolean,         // single-use flag
  expiresAt: Date,       // TTL index (see below)
  createdAt: Date,
}
```

**Index:** `{ expiresAt: 1 }` with `expireAfterSeconds: 0` — Mongo auto-cleans expired records.

**Migration path:** replace the `Map<string, OtpRecord>` in `services/otpService.ts`. Keep the exported functions `createOtp` and `verifyOtp` with the same signatures — controllers don't need to change.

### `rfqQuote` — the frozen priced quote

```ts
{
  _id: string,              // UUID
  quoteRef: string,         // TXQ-YYYY-NNNNN, unique index
  customerId: string,       // from tradenxt-server (foreign, don't join)
  createdAt: Date,
  validUntil: Date,
  buyer: {
    companyName: string,
    email: string,          // indexed
    mobile: string,
    industry: string,
    deliveryState: string,  // Indian state/UT
    deliveryPincode: string,
  },
  zoneId: string,
  lines: [{                 // full PricedQuoteLine[] frozen
    itemCode: string,
    name: string,
    qty: number,
    uom: string,
    unitPrice: number,
    lineSubtotal: number,
    gstRate: number,
    gstAmount: number,
    lineTotal: number,
    pricingRuleVersion: string,
  }],
  subtotal: number,
  totalGst: number,
  grandTotal: number,
  currency: 'INR',

  // Release lifecycle
  decision: 'auto' | 'hold',
  status: 'pending_delivery' | 'delivered' | 'held' | 'approved' | 'rejected',
  deliveredAt?: Date,
  approvedAt?: Date,
  approvedBy?: string,      // admin user id
  rejectedAt?: Date,
  rejectionReason?: string,
}
```

**Indexes:**
- `{ quoteRef: 1 }` unique
- `{ 'buyer.email': 1, createdAt: -1 }` for later "look up my past quotes" flows
- `{ status: 1, createdAt: -1 }` for the admin queue query in Package B

**Migration path:** wire the `TODO: persist to Collections.rfqQuote` in `services/quoteOrchestrator.ts`. Insert BEFORE returning from `runQuoteOrchestrator`. Status on insert: `'pending_delivery'` for auto, `'held'` for hold. In `deliverQuote()`, update `status → 'delivered'` and set `deliveredAt` after the mailer returns successfully.

### `lead` — consent audit trail

```ts
{
  _id: string,              // UUID
  email: string,            // indexed, unique
  companyName: string,
  mobile: string,
  industry: string,
  consent: true,            // always true (refused requests never reach here)
  consentTimestamp: Date,
  ipHash: string,           // sha256 of client IP for audit (privacy)
  quoteRefs: string[],      // rfqQuotes this lead has generated
  firstSeenAt: Date,
  lastSeenAt: Date,
}
```

**Index:** `{ email: 1 }` unique.

**Migration path:** currently NOT persisted (a hole in the scaffold — Gap #6 says "reject if consent !== true", which happens, but the audit row is never written). Add a write in `controllers/rfqController.startRfq` after captcha passes, before OTP is created. Use upsert: if email already exists, push new `quoteRef` to the array and update `lastSeenAt`. If new, insert full row.

The `quoteRef` isn't known at `/rfq/start` time (it's assigned in `runQuoteOrchestrator` during `/rfq/verify`). Two options:
- (a) Write lead with empty `quoteRefs` on `/rfq/start`, push `quoteRef` on `/rfq/verify` success
- (b) Write lead only on `/rfq/verify` success

Go with (a) — captures the intent to submit even if OTP is never verified, useful for lead nurturing. Non-negotiable per Gap #6.

### ~~`priceRangeCache`~~ — dropped

Earlier revisions of this handoff described a fourth collection for
zone × category price bands. **Leadership dropped the price-explorer
feature after the v2 review** — exact prices only leave the server via
the emailed PDF post-OTP, no public bands anywhere. Do not model this
collection. `/price-range` no longer exists in the router. `services/
zoneResolver.ts` is kept for freezing `zoneId` onto every `rfqQuote`
(audit), not for any public read path.

Also worth knowing: the delivery-location input on the frontend now
captures **state + pincode together**. Both fields land on
`RfqStartRequest.deliveryState` and `RfqStartRequest.deliveryPincode`,
and both are frozen onto the persisted `rfqQuote.buyer`. When you
model `rfqQuote`, include `buyer.deliveryState: string` alongside
`buyer.deliveryPincode: string`. See the updated `PricedQuote` type
in `src/services/pdfRenderer.ts` for the exact shape.

---

## A.3 Replace remaining in-memory stores

### Idempotency middleware

**File:** `src/middleware/idempotency.ts`

Currently uses `Map<string, Cached>` with a 10-min window. Move to a Mongo collection `idempotencyRecord`:

```ts
{
  _id: string,              // idempotencyKey (UUID from client)
  status: number,           // HTTP status of the cached response
  body: object,             // the response JSON
  expiresAt: Date,          // TTL indexed, +10 min from creation
}
```

TTL index handles cleanup. Wire the middleware to do `findOne + return` on the way in, `updateOne + upsert` in the wrapped `res.json`.

**Note:** this isn't strictly one of the 4 "owned" collections listed above — it's operational plumbing. Add it as a 5th, name it in `db/collections.ts`.

### Rate limiting

**File:** `src/services/rateLimit.ts`

Currently uses `Map<string, Bucket>` with hourly reset. Two ways to handle:

**(preferred)** Redis with `INCR` + `EXPIRE` — atomic, cheap, standard. If Redis isn't available in the environment, note this and go with the Mongo fallback.

**(fallback)** A `rateLimitBucket` Mongo collection with TTL index. Increment via `findOneAndUpdate` with upsert. Slightly slower under load but works.

Either way, keep the exported functions `checkStartRateLimit` and `checkVerifyRateLimit` unchanged so controllers don't touch.

---

## A.4 Verification checklist for Package A

Before handing off to Package B, verify:

- [ ] `mongoose.connect` works, health check exposed
- [ ] Restarting the backend does NOT wipe pending OTPs (verify by submitting an RFQ, restarting, then submitting the OTP — should still work if within the expiry)
- [ ] `rfqQuote` records appear in Mongo after successful `/rfq/verify` on the auto path
- [ ] `rfqQuote.status` transitions correctly: `pending_delivery` → `delivered` after mailer succeeds
- [ ] `lead` records are created on `/rfq/start`, `quoteRefs` appended on `/rfq/verify`
- [ ] Duplicate `/rfq/start` with the same `idempotencyKey` within 10 min returns the cached response (survives restart)
- [ ] Rate limits survive restart (6th request from same IP in an hour still gets 429 even after backend restart)
- [ ] Stub mode still works when `MONGO_URI` is unset (frontend team's dev flow doesn't break)

---

# PACKAGE B: Admin review panel

**Goal:** UI for approving or rejecting held quotes.

**Dependency:** requires Package A's `rfqQuote` collection.

---

## B.1 What "held" means

The orchestrator's release gate currently uses a simple threshold (`HOLD_THRESHOLD_INR = 500_000`). Quotes above ₹5 lakh don't auto-deliver — they land in a queue for a human to review before the PDF goes out. Reasons a real business would review:

- Discount request from a new buyer
- Order size unusually large for the industry
- Product mix flags a case-specific pricing question
- Out-of-network delivery zone

For now, the threshold is the only rule. Future rules go in the orchestrator, not in the admin panel.

**Held quotes exist in Mongo** with `status: 'held'`. Package B provides the UI to move them to `status: 'approved'` (triggers `deliverQuote`) or `status: 'rejected'`.

---

## B.2 Auth (separate JWT — locked decision)

**Do not use tradenxt-platform's session.** Admin panel uses its own JWT-based auth, isolated from the buyer-facing flow.

**MVP:**
- Single admin account from env vars: `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (bcrypt)
- Login endpoint verifies password → issues JWT signed with `ADMIN_JWT_SECRET`
- JWT stored in httpOnly, secure, sameSite=strict cookie
- Middleware `requireAdmin` decodes cookie, attaches `req.admin`, or 401s
- Session TTL: 8 hours

**Post-MVP (out of scope for you):** an `adminUser` collection with multiple accounts, roles, and audit logging on approvals.

---

## B.3 Routes

Mount at `/admin/*`. Add to `routes.ts` or split into a separate `adminRoutes.ts` — your call.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/login` | Login page (public) |
| `POST` | `/admin/login` | Verify credentials → set cookie → redirect to queue |
| `POST` | `/admin/logout` | Clear cookie → redirect to login |
| `GET` | `/admin/queue` | List of held quotes, newest first |
| `GET` | `/admin/quote/:quoteRef` | Quote detail page |
| `GET` | `/admin/quote/:quoteRef/pdf` | Serve the PDF for preview (rendered on demand from stored data) |
| `POST` | `/admin/quote/:quoteRef/approve` | Approve → set status → call `deliverQuote` → redirect to queue |
| `POST` | `/admin/quote/:quoteRef/reject` | Reject with optional reason → set status → redirect to queue |

All routes except `/admin/login` require `requireAdmin`.

---

## B.4 Views (server-rendered — locked decision)

**Do not build an SPA.** Server-rendered HTML per locked decision. Use EJS, Handlebars, or Pug — your call, EJS is closest to what you probably know. Or plain template literals if you want zero deps.

**Pages:**

### Login (`/admin/login`)
- Email + password form
- Error message on failed attempts (generic — don't reveal which field is wrong)
- Rate-limited (5 attempts per IP per 15 min — reuse the rateLimit service or hardcode)

### Queue (`/admin/queue`)
- Table: quoteRef, company name, grand total, submitted, delivery zone, [View] link
- Filter: date range, zone, total range (nice-to-haves, not required for MVP)
- Only shows `status: 'held'` quotes
- Sort: newest first by default

### Quote detail (`/admin/quote/:quoteRef`)
- Buyer block: company, email, mobile, industry, pincode
- Line-item table (same shape as PDF): item, qty, unit price, GST, total
- Totals block: subtotal, GST, grand total (bold)
- PDF preview: `<iframe>` pointing at `/admin/quote/:quoteRef/pdf`
- Two buttons:
  - **Approve & send** → POST to `/approve` — confirms in a dialog, then submits
  - **Reject** → shows a textarea for reason, then POST to `/reject`
- Meta: submitted at, held reason (currently just "above threshold"), rfqId, idempotencyKey

### PDF preview (`/admin/quote/:quoteRef/pdf`)
- `GET` reads the `rfqQuote` document, passes to `renderProposalPdf` (already exists), streams as `application/pdf`
- No caching — always fresh render from stored data
- 404 if quote not found

---

## B.5 Approval flow

Critical: the approval calls the EXISTING `deliverQuote(quote)` from `quoteOrchestrator.ts`. You do not write new email code, do not render a new PDF, do not do anything the auto path doesn't already do. You're just moving a held quote onto the delivery path.

```ts
// Pseudocode for POST /admin/quote/:quoteRef/approve
async function approveQuote(req, res) {
  const quote = await RfqQuote.findOne({ quoteRef: req.params.quoteRef, status: 'held' })
  if (!quote) return res.status(404).send('Quote not found or already actioned')

  // Optimistic status update FIRST so a double-click doesn't double-send
  const updated = await RfqQuote.findOneAndUpdate(
    { quoteRef: req.params.quoteRef, status: 'held' },
    {
      status: 'approved',
      approvedAt: new Date(),
      approvedBy: req.admin.id,
    },
    { new: true }
  )
  if (!updated) return res.redirect('/admin/queue')  // someone else got there first

  try {
    await deliverQuote(quote)
    updated.status = 'delivered'
    updated.deliveredAt = new Date()
    await updated.save()
    return res.redirect('/admin/queue')
  } catch (err) {
    // Delivery failed after status flip. Revert to 'held' so it can be retried.
    updated.status = 'held'
    await updated.save()
    // Log + surface error to admin
    return res.status(500).render('error', { message: 'Approval succeeded but delivery failed. Quote returned to queue.' })
  }
}
```

The double-click guard via `findOneAndUpdate` with the `status: 'held'` filter is important — two admins clicking Approve at the same time will result in exactly one delivery, not two.

---

## B.6 Verification checklist for Package B

- [ ] Anonymous access to `/admin/queue` redirects to `/admin/login`
- [ ] Bad password shows generic error, doesn't reveal which field is wrong
- [ ] Successful login sets httpOnly cookie, redirects to queue
- [ ] Queue shows only `held` quotes, sorted newest first
- [ ] Quote detail renders all buyer fields and line items correctly
- [ ] PDF preview iframe loads a valid PDF (verify with `file` command or by opening in a new tab)
- [ ] Approve button triggers `deliverQuote` — verify email is sent (or logged in stub mode)
- [ ] Quote status transitions: `held` → `approved` → `delivered` on success; reverts to `held` on delivery failure
- [ ] Reject button captures reason, status becomes `rejected`, no email sent
- [ ] Double-click on Approve results in exactly one delivery attempt
- [ ] Logout clears the cookie, subsequent access to `/admin/queue` redirects to login
- [ ] Session expires after 8 hours

---

## 8. What NOT to do

Non-negotiable, in priority order:

1. **Do not query `productMaster`, `rateMaster`, `Category`, `PriceList`, `Customer`, or `Order` directly from Mongo.** Always via `tradenxtClient`. This is the ownership boundary — violating it means schema drift, broken pricing, and the whole design falls apart.

2. **Do not add price fields to the `Product` type on the frontend or in `shared/api-contracts.ts`.** The type-level guarantee is that the browser never sees prices before OTP. If you catch yourself typing `price: number` in a `Product`-shaped type, stop.

3. **Do not re-compute prices in the admin panel, in the PDF renderer, or anywhere in this codebase.** The `rfqQuote` document is the source of truth. If a number needs to appear in the UI, read it from the document.

4. **Do not skip the `consent: true` check on `/rfq/start`.** Gap #6 is a real compliance requirement.

5. **Do not use Puppeteer for PDF.** The review flagged it as the heaviest thing in the stack; `pdf-lib` handles the job.

6. **Do not merge admin auth with tradenxt-platform's session.** Separate JWT is a locked decision.

7. **Do not modify `shared/api-contracts.ts` without coordinating** — the frontend consumes it directly.

---

## 9. Waiting on tradenxt-server maintainer

Four items are pending on tradenxt-server's side — three endpoints plus the service-user JWT below. `tradenxtClient.ts` assumes response shapes that will need adjustment when the real endpoints ship:

| Endpoint | Purpose | Status |
|---|---|---|
| `GET /catalog/products/public` | Anonymous price-less catalogue | Maintainer confirmed will build |
| `POST /catalog/pricing/calculate` | Bulk pricing for RFQ | Maintainer confirmed will build |
| `POST /customers/ensure-lead` | Idempotent customer creation by email | Maintainer confirmed will build |

None of these block Package A or B. Note the stub fallback did NOT exist when this document was written — `tradenxtClient.ts` called the upstream unconditionally and threw when it was absent, which 500'd `/rfq/verify` with the buyer's OTP already spent. It was added in commit `ac6ccc4`: every call now catches network errors and non-2xx answers, logs a warning, and returns typed stub data, so the RFQ flow completes end to end without the upstream. When the endpoints land, `tradenxtClient.ts` needs a small update to match real response shapes. Won't be your problem for these packages.

**Service-to-service auth** is a bearer JWT (existing tradenxt-server pattern). A dedicated service user's tokens will be provisioned and set in env as `TRADENXT_SERVICE_TOKEN`. Refresh logic (tokens expire in 7 days) is a nice-to-have but not required for the MVP.

---

## 10. Testing workflow

**Local stub mode (no creds):**

```bash
cd tradenxt-price-discovery/backend
npm install
npm run dev
```

Backend runs on `:3001` in full stub mode — mailer logs to console, captcha auto-passes, catalogue is mocked.

**Once Package A is done, with local Mongo:**

```bash
export MONGO_URI=mongodb://localhost:27017
export MONGO_DB=tradenxt-pd-dev
npm run dev
```

Data persists across restarts. Use `mongosh` to inspect collections.

**Full flow test:**

1. Submit RFQ via curl or the frontend
2. Grep backend terminal for OTP: `[mailer:stub] OTP 123456 →`
3. Submit OTP → orchestrator runs → quote persists → if auto, PDF stub-logged; if hold, admin panel shows it in queue

**Hold-path test:** submit an RFQ with quantities that push grand total above ₹5 lakh. Verify:
- Quote appears in `/admin/queue`
- Detail page shows correct data
- PDF preview renders
- Approve triggers `deliverQuote` and moves status to `delivered`

---

## 11. Files you'll receive

- Full scaffold source (all files listed in section 5)
- `shared/api-contracts.ts` — contracts (don't modify)
- Sample rendered PDF for reference (`sample-quote.pdf`)
- This document

Recommended reading order:
1. This doc, sections 1-8
2. `shared/api-contracts.ts` — understand the types you'll persist
3. `services/quoteOrchestrator.ts` — see how quotes are built and where you'll insert persistence
4. `services/otpService.ts` and `middleware/idempotency.ts` — the in-memory stores you're replacing
5. `services/pdfRenderer.ts` — you won't touch it, but read the types to know what `rfqQuote` needs to store

---

## Summary

**Package A:**
- Wire Mongoose
- Model 4 collections + idempotency
- Replace in-memory OTP, idempotency, rate limit stores
- Persist `rfqQuote` and `lead` (the missing Gap #6 write)
- Verify stub mode still works

**Package B:**
- Separate JWT auth
- Server-rendered pages: login, queue, quote detail, PDF preview
- Approve triggers existing `deliverQuote`
- Reject with reason
- Double-click safety via status filter

Do not violate the ownership boundary. Do not add prices to the `Product` type.
