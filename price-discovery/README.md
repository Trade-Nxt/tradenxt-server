# tradenxt-price-discovery

Anonymous B2B RFQ intake, OTP verification, and PDF quotation delivery.
A **thin service** that sits on top of `tradenxt-server` and reuses its
PricingEngine, Product, Category, and Customer models.

Part of the [Trade-Nxt](https://github.com/Trade-Nxt) platform.

---

## Status

**Scaffold + stub mode.** All 4 public endpoints work end-to-end without
credentials: mailer logs OTPs and would-send PDFs to the console, captcha
auto-passes, catalogue returns mock data. Real Mongoose models, real
integration with tradenxt-server, admin panel, and prod deploy are in
progress.

See `docs/HANDOFF-Package-A-B.md` for the active backend work packages.

---

## Quick start

### Option 1: local Node

Requires Node 20+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Backend listens on `http://localhost:3001`. All endpoints under `/api/*`.

### Option 2: docker compose

```bash
cp .env.example .env.local
docker compose up --build
```

Brings up the service on `:3001` + a Mongo instance on `:27018` (external
port — avoids clash with tradenxt-server's Mongo on `:27017`).

### Health check

```bash
curl http://localhost:3001/api/health
# {"status":"ok","service":"price-discovery"}
```

---

## Endpoints exposed

| Method | Path | Purpose |
|---|---|---|
| `GET`  | `/api/health` | Liveness — used by docker-compose |
| `GET`  | `/api/catalogue` | Priceless catalogue (proxies tradenxt-server) |
| `POST` | `/api/rfq/start` | RFQ intake → OTP via Zoho ZeptoMail |
| `POST` | `/api/rfq/verify` | OTP verify → orchestrator → sent or held |

When mounted behind `tradenxt-platform`, public paths become
`/api/v1/pd/...` — the platform (or a reverse proxy) adds the prefix.

---

## What lives here vs tradenxt-server

| Concern | Lives in |
|---|---|
| Product catalogue | tradenxt-server (proxied) |
| Category tree | tradenxt-server (proxied) |
| Pricing math | **tradenxt-server PricingEngine** (called via HTTP) |
| Customer records | tradenxt-server (created on-the-fly for anonymous buyers) |
| OTP + captcha + rate limit | **price-discovery** |
| Lead capture + consent audit | **price-discovery** |
| RFQ quotes (frozen prices, PDF-ready) | **price-discovery** |
| PDF generation | **price-discovery** (`pdf-lib` direct-draw) |
| Zoho ZeptoMail delivery | **price-discovery** |
| Admin review of held quotes | **price-discovery** (separate JWT) |
| Zone resolution (pincode → zoneId, for audit) | **price-discovery** |

### The ownership boundary (hard rule)

price-discovery **NEVER** queries product, category, price, or customer
data from Mongo directly. All of that lives in tradenxt-server and is
accessed via `services/tradenxtClient.ts`. This lets tradenxt-server
evolve its schema without breaking us.

---

## Folder layout

```
tradenxt-price-discovery/
├── shared/
│   └── api-contracts.ts        Types shared with frontend
├── src/
│   ├── index.ts                Express app + optional standalone dev server
│   ├── config.ts               Typed env-driven config
│   ├── routes.ts               All routes in one place
│   ├── controllers/            request → response glue
│   ├── services/
│   │   ├── tradenxtClient.ts     HTTP client for tradenxt-server
│   │   ├── quoteOrchestrator.ts  runQuoteOrchestrator + deliverQuote
│   │   ├── pdfRenderer.ts        pdf-lib direct-draw quotation
│   │   ├── mailer.ts             Zoho ZeptoMail + stub mode
│   │   ├── captcha.ts            Cloudflare Turnstile + stub mode
│   │   ├── otpService.ts         Generate + verify (in-memory)
│   │   ├── rateLimit.ts          Hourly buckets (in-memory)
│   │   └── zoneResolver.ts       Pincode → zoneId
│   ├── db/
│   │   ├── mongo.ts              Mongoose connection (placeholder)
│   │   └── collections.ts        Collection names + read helpers
│   └── middleware/
│       ├── errorHandler.ts
│       └── idempotency.ts        10-min cache (in-memory)
├── docs/                       ARCHITECTURE.md and handoff docs
├── tests/                      test suite (empty for now)
├── scripts/                    ops scripts (nightly job placeholder)
├── .env.example
├── docker-compose.yml
├── Dockerfile
├── package.json
└── tsconfig.json
```

---

## Locked decisions

| Decision | Value | Why |
|---|---|---|
| Backend language | TypeScript strict | Shared contracts with frontend |
| DB library | Mongoose | Team convention |
| Frontend location | `tradenxt-platform/e-shop/` served at `/e-shop` | Colleague chose |
| Mail | **Zoho ZeptoMail** (deliberately NOT tradenxt-server's AWS SES) | Isolation |
| Captcha | Cloudflare Turnstile | Free, privacy-friendly |
| PDF | pdf-lib (direct-draw, no Puppeteer) | Puppeteer flagged too heavy in review |
| GST location | tradenxt-server's PricingEngine, per line | PDF renderer stays a pure view |
| Admin auth | Separate JWT (not tradenxt-platform session) | Isolation of concerns |
| Pricing source | tradenxt-server (never duplicated here) | Single source of truth |
| Price freezing | Old PDFs never re-price; new quotes always use latest | Audit safety |
| Zone resolution | Owned by price-discovery | tradenxt-server confirmed no zones model; used only for freezing zoneId on quote (audit) |

---

## Six operational gaps

| # | Gap | Where handled | Status |
|---|---|---|---|
| 1 | Rate limiting | `services/rateLimit.ts` | ✅ in-memory (Package A → Mongo/Redis) |
| 2 | Idempotency | `middleware/idempotency.ts` | ✅ in-memory (Package A → Mongo) |
| 3 | Mail-send retry | `services/mailer.ts` | 🚧 not scaffolded — Package D |
| 4 | Pricing-rule versioning | `services/quoteOrchestrator.ts` | ✅ `pricingRuleVersion` per line |
| 5 | GST/tax handling | tradenxt-server PricingEngine | ✅ per-line on quote |
| 6 | Lead-data consent | `controllers/rfqController.ts` | ⚠️ check ✅, persistence ❌ (Package A) |

---

## Waiting on tradenxt-server maintainer

Three endpoints pending. `tradenxtClient.ts` assumes shapes; will be
adjusted when real endpoints ship.

- `GET /catalog/products/public` — anonymous price-less catalogue
- `POST /catalog/pricing/calculate` — bulk pricing for RFQ
- `POST /customers/ensure-lead` — idempotent customer creation

None of these block the current in-progress work packages.

---

## Docs

- `docs/HANDOFF-Package-A-B.md` — Mongoose day + admin panel handoff
- `docs/ARCHITECTURE.md` — end-to-end architecture, ownership boundary,
  buyer journey

---

## Related repos

- `tradenxt-server` — upstream backend (product, pricing, customer)
- `tradenxt-platform` — B2B SaaS frontend (hosts `/e-shop` where our
  catalogue lives)
- `tradenxt-login` — auth service (not directly used by us)

---

## License

Apache-2.0 — see [LICENSE](./LICENSE).
