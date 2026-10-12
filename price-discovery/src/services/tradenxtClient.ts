/**
 * HTTP client for calling tradenxt-server internally.
 *
 * The price-discovery service is a thin orchestrator — it does NOT own
 * pricing logic, product data, or category trees. Anything about those
 * three lives in tradenxt-server (see its Product, Category, PriceList
 * models and PricingEngine service). This client is the seam.
 *
 * Anonymous buyers don't have a Customer record in tradenxt-server, so
 * `ensureLeadCustomer` creates one on the fly at OTP-verify time using
 * the verified work email. That gives PricingEngine a customer context
 * to compute against, and lets the same person come back later and get
 * consistent pricing tied to their email.
 *
 * Service-to-service auth: JWT signed with PD_SERVICE_JWT_SECRET (shared
 * between PD and tradenxt-server). The token is generated at runtime —
 * no need to pre-sign and store a token.
 *
 * ── Stub fallback ────────────────────────────────────────────
 * Those endpoints are still being built by the tradenxt-server team, so
 * every call here falls back to stub data when the upstream is
 * unreachable or answers non-2xx: log a warning, return a typed stub,
 * never throw. Same fail-open shape as the rate limiter and the mail
 * queue, and for the same reason — a dependency being down should not
 * take the buyer down with it.
 *
 * It matters most on /rfq/verify. By the time pricing is called the
 * buyer's OTP is already spent, so throwing there strands them with no
 * quote and no way to retry. Degrading to stub numbers keeps the flow
 * whole; the warning in the log is how we know it happened.
 *
 * The stub is for development and for outages, NOT a pricing source.
 * When the real endpoints land, the happy path takes over automatically
 * and only the fallback branch stays behind.
 */

import { createHash, createHmac } from 'node:crypto'
import { config } from '../config.js'
import type { CartLine, Product } from '../../shared/api-contracts.js'

// ─── JWT generation ───────────────────────────────────────────
// Generate service token at runtime using PD_SERVICE_JWT_SECRET

function base64UrlEncode(data: string): string {
  return Buffer.from(data).toString('base64url')
}

function generateServiceToken(): string {
  const secret = config.tradenxt.serviceSecret
  if (!secret) return ''

  const header = { alg: 'HS256', typ: 'JWT' }
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    sub: 'price-discovery',
    aud: 'price-discovery',
    iat: now,
    exp: now + 3600, // 1 hour validity
  }

  const encodedHeader = base64UrlEncode(JSON.stringify(header))
  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signatureInput = `${encodedHeader}.${encodedPayload}`
  const signature = createHmac('sha256', secret)
    .update(signatureInput)
    .digest('base64url')

  return `${encodedHeader}.${encodedPayload}.${signature}`
}

// ─── Shapes returned by tradenxt-server ───────────────────────
// These reflect the endpoints in tradenxt-server's README. Adjust the
// field names once we see the real response bodies.

interface TradenxtPricedLine {
  itemCode: string
  name: string
  qty: number
  uom: string
  unitPrice: number
  lineSubtotal: number
  gstRate: number
  gstAmount: number
  lineTotal: number
  pricingRuleVersion: string

  // Catalogue detail the PDF's tax-invoice layout renders. Optional
  // because the real endpoint is not built yet and we must not assume
  // which of these it will send; the renderer prints a dash for anything
  // missing rather than failing.
  brand?: string
  category?: string
  categoryId?: string
  unit?: string
  packSize?: number
  packLabel?: string
  packUom?: string
  hsnCode?: string
  description?: string
  mrp?: number
}

interface TradenxtPricingResponse {
  lines: TradenxtPricedLine[]
  subtotal: number
  totalGst: number
  grandTotal: number
  currency: 'INR'
}

interface TradenxtCustomer {
  id: string
  email: string
}

// ─── Client ───────────────────────────────────────────────────

async function call<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = `${config.tradenxt.baseUrl}${path}`
  const token = generateServiceToken()
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`tradenxt-server ${path} failed: ${res.status} ${text}`)
  }
  return (await res.json()) as T
}

/**
 * Why the upstream call failed, short enough for one log line.
 *
 * A failed `fetch` surfaces as a TypeError whose `cause` carries the real
 * reason (ECONNREFUSED, ENOTFOUND, ETIMEDOUT), sometimes wrapped in an
 * AggregateError when several addresses were tried.
 */
function failureReason(err: unknown): string {
  const e = err as { message?: string; cause?: { code?: string; message?: string } }
  return e?.cause?.code ?? e?.cause?.message ?? e?.message ?? String(err)
}

/**
 * Run an upstream call, falling back to a stub if anything goes wrong —
 * a dead socket, a timeout, or a non-2xx answer. Never throws.
 */
async function withStub<T>(
  fn: string,
  attempt: () => Promise<T>,
  stub: () => T
): Promise<T> {
  try {
    return await attempt()
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      `[tradenxtClient] ${fn} upstream unreachable, using stub — ${failureReason(err)}`
    )
    return stub()
  }
}

/** Fetch the full public catalogue — proxied for the buyer's browse flow. */
export async function fetchProducts(): Promise<Product[]> {
  return withStub('fetchProducts', () => call<Product[]>('/products'), stubProducts)
}

export async function fetchCategories(): Promise<string[]> {
  return withStub('fetchCategories', () => call<string[]>('/categories'), stubCategories)
}

/**
 * Ensure a Customer exists for this lead's email. Idempotent —
 * returning-buyer emails resolve to the same Customer id and get
 * consistent pricing across visits.
 */
export async function ensureLeadCustomer(input: {
  companyName: string
  email: string
  mobile: string
  industry: string
}): Promise<TradenxtCustomer> {
  return withStub(
    'ensureLeadCustomer',
    () =>
      call<TradenxtCustomer>('/customers/ensure-lead', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    () => stubCustomer(input.email)
  )
}

/**
 * Call the PricingEngine. Returns line-level prices + GST already
 * computed. price-discovery never does the math itself.
 */
export async function calculatePricing(input: {
  customerId: string
  lines: CartLine[]
  deliveryPincode: string
}): Promise<TradenxtPricingResponse> {
  return withStub(
    'calculatePricing',
    () =>
      call<TradenxtPricingResponse>('/pricing/calculate', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    () => stubPricing(input.lines)
  )
}

// ─── Stub data ────────────────────────────────────────────────
// Development and outage fallback only. Shapes match the real contract
// exactly so the orchestrator, the PDF renderer and the admin panel all
// behave identically whichever side produced the numbers.

/** Stable pseudo-random in [min, max] derived from a string. */
function seeded(seed: string, min: number, max: number): number {
  const hash = createHash('sha256').update(seed).digest()
  return min + (hash.readUInt32BE(0) % (max - min + 1))
}

/** Deterministic customer id, so a returning email resolves the same way. */
function stubCustomer(email: string): TradenxtCustomer {
  const id = createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 24)
  return { id: `stub-cus-${id}`, email }
}

const STUB_GST_RATE = 0.18

/**
 * Price the requested lines.
 *
 * One line out per line in, because the orchestrator freezes these onto
 * the quote and the PDF renders them — dropping or inventing lines would
 * produce a quotation that does not match what the buyer asked for.
 * Unit price is seeded from the item code so the same basket quotes the
 * same way twice, which keeps the idempotency replay honest.
 */
function stubPricing(lines: CartLine[]): TradenxtPricingResponse {
  const priced: TradenxtPricedLine[] = lines.map((line) => {
    const unitPrice = seeded(line.itemCode, 120, 4800)
    const lineSubtotal = unitPrice * line.qty
    const gstAmount = Math.round(lineSubtotal * STUB_GST_RATE * 100) / 100
    return {
      itemCode: line.itemCode,
      name: `${line.itemCode} (stub pricing - upstream unavailable)`,
      qty: line.qty,
      uom: 'piece',
      unitPrice,
      lineSubtotal,
      gstRate: STUB_GST_RATE,
      gstAmount,
      lineTotal: Math.round((lineSubtotal + gstAmount) * 100) / 100,
      // Marked so a stub-priced quote is identifiable in rfqQuote later.
      pricingRuleVersion: 'stub-fallback',

      // Catalogue detail. Every value is deliberately self-identifying as
      // fake — an HSN code of 00000000 is not a code anyone could mistake
      // for a verified classification, which matters because the PDF this
      // feeds is a document the buyer may hand to an accountant.
      //
      // Plain hyphens, not em dashes, in any string that reaches the PDF:
      // the renderer's safe() keeps Latin-1 only and turns U+2014 into a
      // literal '?' on the page. See safe() in pdfRenderer.ts.
      brand: 'Generic',
      category: 'Stub Category > Stub Sub > Stub Type',
      categoryId: 'STUB-00000001',
      unit: 'piece',
      packSize: 1,
      packLabel: '1 Pc',
      packUom: 'piece',
      hsnCode: '00000000',
      description: 'Stub product - upstream pricing service unavailable',
      // MRP is deliberately NOT set. Inventing one would print a
      // fabricated "you saved" figure on a document the buyer may rely on.
    }
  })

  const subtotal = priced.reduce((sum, l) => sum + l.lineSubtotal, 0)
  const totalGst = Math.round(priced.reduce((sum, l) => sum + l.gstAmount, 0) * 100) / 100
  return {
    lines: priced,
    subtotal,
    totalGst,
    grandTotal: Math.round((subtotal + totalGst) * 100) / 100,
    currency: 'INR',
  }
}

/** A small, priceless catalogue — Product carries no price, by design. */
function stubProducts(): Product[] {
  return [
    {
      itemCode: 'ADH-3M-9448',
      name: '3M 9448 Double-Sided Tissue Tape 25mm × 50m',
      brand: '3M',
      category: 'Adhesives & Tapes',
      shortDescription: 'High-tack double-coated tissue tape for general assembly.',
      uom: 'roll',
      moq: 10,
      step: 5,
      leadTimeDays: 3,
      stock: 'in_stock',
      specs: [
        { label: 'Width', value: '25 mm' },
        { label: 'Length', value: '50 m' },
      ],
      accent: '#3d8ee0',
    },
    {
      itemCode: 'ABR-NOR-A275',
      name: 'Norton A275 Abrasive Sheet P120',
      brand: 'Norton',
      category: 'Abrasives',
      shortDescription: 'Anti-clog aluminium oxide sheet for paint prep.',
      uom: 'pc',
      moq: 50,
      step: 25,
      leadTimeDays: 5,
      stock: 'made_to_order',
      specs: [
        { label: 'Grit', value: 'P120' },
        { label: 'Size', value: '230 × 280 mm' },
      ],
      accent: '#1f9d6b',
    },
    {
      itemCode: 'SAF-HON-L31',
      name: 'Honeywell L31 Safety Goggles',
      brand: 'Honeywell',
      category: 'Safety',
      shortDescription: 'Anti-fog polycarbonate goggles, indirect vent.',
      uom: 'pc',
      moq: 12,
      step: 6,
      leadTimeDays: 2,
      stock: 'low_stock',
      specs: [
        { label: 'Lens', value: 'Polycarbonate' },
        { label: 'Standard', value: 'IS 5983' },
      ],
      accent: '#b42318',
    },
  ]
}

function stubCategories(): string[] {
  return ['Adhesives & Tapes', 'Abrasives', 'Safety']
}
