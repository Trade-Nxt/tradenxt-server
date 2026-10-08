/**
 * Proposal PDF renderer — direct-draw via pdf-lib.
 *
 * Pure renderer: takes a fully-priced quote document and turns it into
 * PDF bytes. All numbers (line prices, GST, totals) are ALREADY computed
 * by the quote engine and stored on the quote — this function never
 * calculates a rupee. Keeps audit simple: the persisted quote IS the
 * source of truth, the PDF is just a view of it.
 *
 * Why pdf-lib (not Puppeteer): no headless Chromium, small footprint,
 * runs inside a regular Node function. The review flagged Puppeteer as
 * the heaviest thing in the stack.
 *
 * Note on currency glyph: StandardFonts (Helvetica) uses WinAnsi
 * encoding, which does NOT include the ₹ (U+20B9) rupee glyph. Drawing
 * a ₹ will throw. We prefix amounts with "INR " instead — a common
 * convention in B2B invoices anyway. If we later want a real ₹, embed
 * a Unicode font (e.g. Noto Sans) via fontkit + doc.registerFontkit.
 */

import {
  PDFDocument,
  PDFFont,
  PDFPage,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib'
import { formatIstDate } from './date.js'

// ─── Shapes ──────────────────────────────────────────────────

export interface PricedQuoteLine {
  itemCode: string
  name: string
  qty: number
  uom: string
  unitPrice: number       // computed by quote engine
  lineSubtotal: number    // qty × unitPrice
  gstRate: number         // e.g. 0.18
  gstAmount: number       // lineSubtotal × gstRate
  lineTotal: number       // lineSubtotal + gstAmount
  pricingRuleVersion: string  // gap #4 — audit trail

  // ─── Catalogue detail (optional) ───────────────────────────
  // Everything below is optional on purpose: quotes issued before these
  // existed still parse, and the stub upstream can fill what it knows.
  // The PDF renders a dash where a value is missing rather than failing.
  brand?: string
  /** Human-readable hierarchy, e.g. "Construction > Tools > Shovel". */
  category?: string
  /** Catalogue id for the category, e.g. "TH-00000004". */
  categoryId?: string
  /** Selling unit, e.g. "piece", "kg", "box". */
  unit?: string
  packSize?: number
  /** Printed pack description, e.g. "1 Pc", "150 ml". */
  packLabel?: string
  packUom?: string
  /** HSN classification for the tax invoice, e.g. "82011000". */
  hsnCode?: string
  /** Marketing description shown under the product name on the PDF. */
  description?: string
  /**
   * Maximum retail price per unit, when the catalogue carries one.
   * Drives the "you saved" line. Absent means no saving is claimed —
   * the PDF says nothing rather than inventing a discount.
   */
  mrp?: number
}

export interface PricedQuote {
  quoteRef: string
  createdAt: string
  validUntil: string
  buyer: {
    companyName: string
    email: string
    mobile: string
    industry: string
    deliveryState: string   // Indian state/UT (audit + rendering)
    deliveryPincode: string
  }
  zoneId: string
  lines: PricedQuoteLine[]
  subtotal: number
  totalGst: number
  grandTotal: number
  currency: 'INR'
  notes?: string
}

// ─── Constants ───────────────────────────────────────────────

const PAGE_W = 595 // A4 portrait, points
const PAGE_H = 842
const MARGIN = 40
const CONTENT_W = PAGE_W - 2 * MARGIN

const COLORS = {
  ink:     rgb(0.10, 0.11, 0.12),
  body:    rgb(0.20, 0.22, 0.24),
  muted:   rgb(0.45, 0.48, 0.52),
  hairline: rgb(0.85, 0.87, 0.89),
  band:    rgb(0.96, 0.97, 0.98),
  accent:  rgb(0.15, 0.45, 0.35), // muted forest green
  watermark: rgb(0.94, 0.95, 0.96),
} as const

const FONT = {
  h1: 22,
  h2: 13,
  body: 10,
  small: 8.5,
  tableHead: 7.2,
  tableBody: 8,
  tableTiny: 6.6,
} as const

// Column layout for the line-item table.
// x offsets relative to MARGIN, widths in points. Sum ≤ CONTENT_W.
// Nine-column quotation layout. Each width is at least the wider of its
// header and its widest realistic value, measured with the actual fonts
// rather than eyeballed, so nothing clips as figures grow into lakhs.
// Widths sum to exactly CONTENT_W (515pt).
//
// There was a tenth column, HSN, until the codes turned out to be stub
// placeholders; its width went to the product column. Re-adding it when
// real catalogue data lands is a change to this table and to the two
// draw functions below, nothing deeper — the field is still carried on
// the line and still persisted.
const TABLE_COLS = {
  sr:       { x: 0,   w: 16,  align: 'left'  as const },
  desc:     { x: 16,  w: 165, align: 'left'  as const },
  qty:      { x: 181, w: 28,  align: 'right' as const },
  uom:      { x: 209, w: 28,  align: 'left'  as const },
  unitPrice:{ x: 237, w: 58,  align: 'right' as const },
  taxable:  { x: 295, w: 66,  align: 'right' as const },
  gstRate:  { x: 361, w: 30,  align: 'right' as const },
  gstAmt:   { x: 391, w: 58,  align: 'right' as const },
  total:    { x: 449, w: 66,  align: 'right' as const },
}

// A row carries the product name, then one muted line with the item code
// and brand/pack. It was three stacked lines while the description was
// rendered too, which is why this used to be 40.
const ROW_H = 30
const TABLE_HEADER_H = 20
const FOOTER_ZONE_Y = 100 // don't draw table rows below this y

// ─── Public API ──────────────────────────────────────────────

export async function renderProposalPdf(quote: PricedQuote): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Quotation ${quote.quoteRef}`)
  doc.setAuthor('TradeNXT')
  doc.setSubject('B2B price quotation')
  doc.setCreator('tradenxt-price-discovery')
  doc.setProducer('pdf-lib')

  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const mono = await doc.embedFont(StandardFonts.Courier)

  const fonts: Fonts = { regular, bold, mono }

  const ctx: RenderCtx = {
    doc,
    fonts,
    page: doc.addPage([PAGE_W, PAGE_H]),
    y: PAGE_H - MARGIN,
    pageNumber: 1,
  }

  drawWatermark(ctx)
  drawHeader(ctx, quote)
  drawMetaRow(ctx, quote)
  drawBuyerBlock(ctx, quote)
  drawLineItems(ctx, quote)
  drawTotals(ctx, quote)
  // Footers are drawn last, once per page, so "Page X of Y" is accurate.
  drawAllFooters(ctx, quote)

  return doc.save()
}

// ─── Types & helpers ─────────────────────────────────────────

interface Fonts {
  regular: PDFFont
  bold: PDFFont
  mono: PDFFont
}

interface RenderCtx {
  doc: PDFDocument
  fonts: Fonts
  page: PDFPage
  y: number // current cursor from top; pdf-lib y is bottom-origin so we subtract as we go
  pageNumber: number
}

/**
 * pdf-lib's StandardFonts use WinAnsi encoding — non-Latin-1 chars throw.
 * Replace anything outside printable ASCII/Latin-1 with '?' so a stray
 * emoji in a product name doesn't crash a whole quotation.
 */
function safe(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

/** Indian number format: 12,34,567.89 */
function formatINR(n: number): string {
  const rounded = Math.round(n * 100) / 100
  const [intRaw, dec = '00'] = rounded.toFixed(2).split('.')
  const negative = intRaw.startsWith('-')
  const digits = negative ? intRaw.slice(1) : intRaw
  const lastThree = digits.slice(-3)
  const rest = digits.slice(0, -3)
  const withCommas = rest
    ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree
    : lastThree
  return `${negative ? '-' : ''}INR ${withCommas}.${dec}`
}

/**
 * ISO date → "15 Sep 2026", read in IST. See services/date.ts for why
 * the timezone is named explicitly; the admin panel shares the helper.
 */
const formatDate = formatIstDate

/** GST rate 0.18 → "18%" */
function formatPct(rate: number): string {
  const pct = rate * 100
  return `${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`
}

/** Truncate text so it fits in maxWidth at the given font/size, adding … */
function truncate(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const t = safe(text)
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t
  const ellipsis = '…'
  let lo = 0
  let hi = t.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    const candidate = t.slice(0, mid) + ellipsis
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return t.slice(0, lo) + ellipsis
}

/** Draw right-aligned text. x is the RIGHT edge, not left. */
function drawRight(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = COLORS.body
) {
  const w = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: x - w, y, font, size, color })
}

// ─── Sections ────────────────────────────────────────────────

function drawWatermark(ctx: RenderCtx) {
  // Diagonal "TradeNXT" behind content, very light. Drawn first so
  // everything else paints over it.
  ctx.page.drawText('TradeNXT', {
    x: 90,
    y: 380,
    size: 90,
    font: ctx.fonts.bold,
    color: COLORS.watermark,
    rotate: degrees(30),
  })
}

function drawHeader(ctx: RenderCtx, quote: PricedQuote) {
  const { page, fonts } = ctx
  const top = PAGE_H - MARGIN

  // Wordmark left
  page.drawText('TradeNXT', {
    x: MARGIN,
    y: top - 18,
    size: FONT.h1,
    font: fonts.bold,
    color: COLORS.ink,
  })
  page.drawText('B2B trade platform', {
    x: MARGIN,
    y: top - 32,
    size: FONT.small,
    font: fonts.regular,
    color: COLORS.muted,
  })

  // Quotation block right
  drawRight(page, 'QUOTATION', PAGE_W - MARGIN, top - 6, fonts.bold, FONT.h2, COLORS.accent)
  drawRight(page, safe(quote.quoteRef), PAGE_W - MARGIN, top - 22, fonts.mono, FONT.body, COLORS.ink)

  // Separator hairline
  page.drawLine({
    start: { x: MARGIN, y: top - 44 },
    end:   { x: PAGE_W - MARGIN, y: top - 44 },
    thickness: 0.5,
    color: COLORS.hairline,
  })

  ctx.y = top - 60
}

function drawMetaRow(ctx: RenderCtx, quote: PricedQuote) {
  const { page, fonts } = ctx
  const y = ctx.y

  const items: [string, string][] = [
    ['Issued',       formatDate(quote.createdAt)],
    ['Valid until',  formatDate(quote.validUntil)],
    ['Delivery zone', safe(quote.zoneId)],
  ]

  const colW = CONTENT_W / items.length
  items.forEach(([label, value], i) => {
    const x = MARGIN + i * colW
    page.drawText(label.toUpperCase(), {
      x, y, size: FONT.small, font: fonts.regular, color: COLORS.muted,
    })
    page.drawText(value, {
      x, y: y - 13, size: FONT.body, font: fonts.bold, color: COLORS.ink,
    })
  })

  ctx.y = y - 34
}

function drawBuyerBlock(ctx: RenderCtx, quote: PricedQuote) {
  const { page, fonts } = ctx
  const y = ctx.y

  // Section label
  page.drawText('QUOTED TO', {
    x: MARGIN, y,
    size: FONT.small, font: fonts.regular, color: COLORS.muted,
  })

  // Company (bold)
  page.drawText(safe(quote.buyer.companyName), {
    x: MARGIN, y: y - 16,
    size: FONT.h2, font: fonts.bold, color: COLORS.ink,
  })

  // Contact grid: email/mobile/industry/pincode
  const rows: [string, string][] = [
    ['Email',    quote.buyer.email],
    ['Mobile',   quote.buyer.mobile],
    ['Industry', quote.buyer.industry],
    ['Delivery', `${quote.buyer.deliveryState}, ${quote.buyer.deliveryPincode}`],
  ]
  const colX = [MARGIN, MARGIN + CONTENT_W / 2]

  rows.forEach((row, i) => {
    const [label, value] = row
    const col = i % 2
    const rowIndex = Math.floor(i / 2)
    const rowY = y - 36 - rowIndex * 16
    page.drawText(`${label}:`, {
      x: colX[col], y: rowY,
      size: FONT.small, font: fonts.regular, color: COLORS.muted,
    })
    page.drawText(safe(value), {
      x: colX[col] + 46, y: rowY,
      size: FONT.body, font: fonts.regular, color: COLORS.body,
    })
  })

  ctx.y = y - 80
}

function drawTableHeader(ctx: RenderCtx) {
  const { page, fonts } = ctx
  const y = ctx.y

  // Header band
  page.drawRectangle({
    x: MARGIN,
    y: y - TABLE_HEADER_H + 4,
    width: CONTENT_W,
    height: TABLE_HEADER_H,
    color: COLORS.band,
  })

  const cells: [keyof typeof TABLE_COLS, string][] = [
    ['sr',        'Sr'],
    ['desc',      'Product'],
    ['qty',       'Qty'],
    ['uom',       'UOM'],
    ['unitPrice', 'Unit Price'],
    ['taxable',   'Taxable Value'],
    ['gstRate',   'GST %'],
    ['gstAmt',    'GST Amount'],
    ['total',     'Total'],
  ]

  const textY = y - 10
  cells.forEach(([key, label]) => {
    const col = TABLE_COLS[key]
    if (col.align === 'right') {
      drawRight(page, label, MARGIN + col.x + col.w, textY, fonts.bold, FONT.tableHead, COLORS.ink)
    } else {
      page.drawText(label, {
        x: MARGIN + col.x + 4, y: textY,
        size: FONT.tableHead, font: fonts.bold, color: COLORS.ink,
      })
    }
  })

  ctx.y = y - TABLE_HEADER_H - 4
}

function drawLineItems(ctx: RenderCtx, quote: PricedQuote) {
  drawTableHeader(ctx)

  quote.lines.forEach((line, i) => {
    // Page break if next row would collide with footer zone.
    if (ctx.y - ROW_H < FOOTER_ZONE_Y) {
      newPage(ctx)
      drawTableHeader(ctx)
    }
    drawLineRow(ctx, line, i + 1, i % 2 === 1)
  })

  // Hairline below the table
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y + 4 },
    end:   { x: PAGE_W - MARGIN, y: ctx.y + 4 },
    thickness: 0.5,
    color: COLORS.hairline,
  })
  ctx.y -= 6
}

function drawLineRow(
  ctx: RenderCtx,
  line: PricedQuoteLine,
  index: number,
  striped: boolean
) {
  const { page, fonts } = ctx
  const y = ctx.y
  const textY = y - 12

  if (striped) {
    page.drawRectangle({
      x: MARGIN,
      y: y - ROW_H + 4,
      width: CONTENT_W,
      height: ROW_H,
      color: COLORS.band,
    })
  }

  const col = (k: keyof typeof TABLE_COLS) => MARGIN + TABLE_COLS[k].x
  const rightOf = (k: keyof typeof TABLE_COLS) =>
    MARGIN + TABLE_COLS[k].x + TABLE_COLS[k].w
  // Anything the upstream did not send prints as an em dash rather than
  // an empty cell, so a missing value reads as "not supplied" instead of
  // looking like a rendering fault.
  const orDash = (v: string | undefined) => (v && v.trim() ? safe(v) : '—')

  // Sr
  page.drawText(String(index), {
    x: col('sr') + 2, y: textY,
    size: FONT.tableBody, font: fonts.regular, color: COLORS.muted,
  })

  // Product block: name on top, then one muted line carrying the item
  // code and the brand/pack.
  //
  // `line.description` is deliberately NOT drawn. It is carried on the
  // line and persisted, but every value available today comes from the
  // pricing stub and reads as placeholder text on a customer-facing
  // document. Draw it again when real catalogue copy arrives.
  const descW = TABLE_COLS.desc.w - 6
  page.drawText(truncate(safe(line.name), fonts.bold, FONT.tableBody, descW), {
    x: col('desc') + 2, y: textY,
    size: FONT.tableBody, font: fonts.bold, color: COLORS.ink,
  })

  // Item code in mono — it is scanned character by character — with the
  // brand and pack continuing on the same line in the body font. Drawn
  // as two runs because only the code wants the monospaced face.
  const codeText = truncate(safe(line.itemCode), fonts.mono, FONT.tableTiny, descW)
  page.drawText(codeText, {
    x: col('desc') + 2, y: textY - 9,
    size: FONT.tableTiny, font: fonts.mono, color: COLORS.muted,
  })

  const brandBits = [line.brand, line.packLabel].filter(Boolean).join(' · ')
  if (brandBits) {
    const codeW = fonts.mono.widthOfTextAtSize(codeText, FONT.tableTiny)
    const restW = descW - codeW - 8
    // Skip rather than crush it: a two-character sliver of brand name
    // beside a long item code is worse than no brand at all.
    if (restW > 24) {
      page.drawText(
        truncate(safe(`· ${brandBits}`), fonts.regular, FONT.tableTiny, restW),
        {
          x: col('desc') + 2 + codeW + 5, y: textY - 9,
          size: FONT.tableTiny, font: fonts.regular, color: COLORS.body,
        }
      )
    }
  }

  // Qty
  drawRight(page, String(line.qty), rightOf('qty') - 2, textY,
    fonts.regular, FONT.tableBody, COLORS.body)

  // UOM — prefer the catalogue unit, fall back to the pricing engine's uom.
  page.drawText(orDash(line.unit ?? line.uom), {
    x: col('uom') + 4, y: textY,
    size: FONT.tableBody, font: fonts.regular, color: COLORS.body,
  })

  // Unit price, with MRP struck above it when the catalogue supplies one.
  drawRight(page, formatINR(line.unitPrice), rightOf('unitPrice') - 2, textY,
    fonts.regular, FONT.tableBody, COLORS.body)
  if (line.mrp !== undefined && line.mrp > line.unitPrice) {
    drawRight(page, `MRP ${formatINR(line.mrp)}`, rightOf('unitPrice') - 2, textY - 8,
      fonts.regular, FONT.tableTiny, COLORS.muted)
  }

  // Taxable value = unit price × qty. Recomputed rather than reusing
  // lineSubtotal so the printed arithmetic is self-consistent even if an
  // upstream ever sends a subtotal that disagrees with its own inputs.
  drawRight(page, formatINR(line.unitPrice * line.qty), rightOf('taxable') - 2, textY,
    fonts.regular, FONT.tableBody, COLORS.body)

  // GST rate + amount
  drawRight(page, formatPct(line.gstRate), rightOf('gstRate') - 2, textY,
    fonts.regular, FONT.tableBody, COLORS.body)
  drawRight(page, formatINR(line.gstAmount), rightOf('gstAmt') - 2, textY,
    fonts.regular, FONT.tableBody, COLORS.body)

  // Line total
  drawRight(page, formatINR(line.lineTotal), rightOf('total') - 2, textY,
    fonts.bold, FONT.tableBody, COLORS.ink)

  ctx.y = y - ROW_H
}

function drawTotals(ctx: RenderCtx, quote: PricedQuote) {
  // If not enough room left, break to a fresh page.
  if (ctx.y - 90 < FOOTER_ZONE_Y) {
    newPage(ctx)
  }

  const { page, fonts } = ctx
  const rightEdge = PAGE_W - MARGIN
  const labelX = rightEdge - 220

  // Taxable value summed from the lines, so the column above visibly
  // adds up to the figure printed here.
  const taxable = quote.lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)

  const rows: { label: string; value: string; bold?: boolean }[] = [
    { label: 'Taxable value', value: formatINR(taxable) },
    { label: 'Total GST', value: formatINR(quote.totalGst) },
    { label: 'Grand total', value: formatINR(quote.grandTotal), bold: true },
  ]

  let y = ctx.y - 8
  rows.forEach(({ label, value, bold }) => {
    const font = bold ? fonts.bold : fonts.regular
    const size = bold ? FONT.h2 : FONT.body
    const color = bold ? COLORS.ink : COLORS.body

    page.drawText(label, { x: labelX, y, size, font, color })
    drawRight(page, value, rightEdge, y, font, size, color)
    y -= bold ? 22 : 16
  })

  // Rule above grand total
  page.drawLine({
    start: { x: labelX, y: ctx.y - 42 },
    end:   { x: rightEdge, y: ctx.y - 42 },
    thickness: 0.5,
    color: COLORS.hairline,
  })

  // Savings against MRP, only when the catalogue actually supplied an MRP
  // above what we charged. No MRP means no claim — a "you saved" line
  // computed from a guess would be a false statement on a tax document.
  const saved = quote.lines.reduce((sum, l) => {
    if (l.mrp === undefined || l.mrp <= l.unitPrice) return sum
    return sum + (l.mrp - l.unitPrice) * l.qty
  }, 0)

  if (saved > 0) {
    page.drawText(`You saved: ${formatINR(saved)}`, {
      x: labelX, y, size: FONT.body, font: fonts.bold, color: COLORS.accent,
    })
    y -= 16
  }

  ctx.y = y - 8
}

/**
 * Stamp the footer on every page in one pass at the end, so
 * "Page X of Y" reflects the real total (unknown until all content
 * is drawn).
 */
function drawAllFooters(ctx: RenderCtx, quote: PricedQuote) {
  const pages = ctx.doc.getPages()
  pages.forEach((page, i) => {
    drawFooterOnPage(page, ctx.fonts, quote, i + 1, pages.length)
  })
}

function drawFooterOnPage(
  page: PDFPage,
  fonts: Fonts,
  quote: PricedQuote,
  pageNum: number,
  pageTotal: number,
) {
  const y = MARGIN + 20

  // Hairline separator
  page.drawLine({
    start: { x: MARGIN, y: y + 34 },
    end:   { x: PAGE_W - MARGIN, y: y + 34 },
    thickness: 0.5,
    color: COLORS.hairline,
  })

  // Provisional-data warning. Shorter than it was: with the HSN column
  // gone the document no longer presents itself as a tax invoice, so it
  // only has to say that these figures are not the final ones.
  page.drawText(
    'Pricing is provisional and subject to final invoice. HSN codes and GST breakdown appear on the invoice.',
    { x: MARGIN, y: y + 13, size: FONT.small, font: fonts.bold, color: COLORS.body }
  )

  page.drawText(
    'This quotation is valid until the date shown above. Prices are frozen at issue.',
    { x: MARGIN, y: y + 2, size: FONT.small, font: fonts.regular, color: COLORS.muted }
  )
  page.drawText(
    `Quote ${safe(quote.quoteRef)} · Generated ${formatDate(quote.createdAt)}`,
    { x: MARGIN, y: y - 8, size: FONT.small, font: fonts.regular, color: COLORS.muted }
  )
  drawRight(page, `Page ${pageNum} of ${pageTotal}`,
    PAGE_W - MARGIN, y - 8, fonts.regular, FONT.small, COLORS.muted)
}

function newPage(ctx: RenderCtx) {
  ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H])
  ctx.pageNumber += 1
  ctx.y = PAGE_H - MARGIN
  drawWatermark(ctx)
}
