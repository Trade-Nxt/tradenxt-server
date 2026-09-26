/**
 * Quote orchestrator.
 *
 * Two exported functions:
 *   - runQuoteOrchestrator: turn a verified RFQ into a frozen PricedQuote
 *   - deliverQuote:         render the PDF and email it to the buyer
 *
 * They're separate so the auto/hold branch can decide whether to send:
 * auto → runQuoteOrchestrator + deliverQuote; hold → runQuoteOrchestrator
 * only, admin panel triggers deliverQuote later after review.
 *
 * runQuoteOrchestrator replaces the "one function, four steps" quote
 * engine from the original architecture. Since tradenxt-server already
 * owns PricingEngine, its job is coordination, not calculation:
 *
 *   1. ensure a Customer exists for the verified email
 *   2. resolve delivery zone from pincode (our concern — tradenxt-server
 *      doesn't model zones)
 *   3. call tradenxt-server's PricingEngine
 *   4. decide release gate — auto or hold
 *   5. persist the priced quote in our own rfqQuote collection
 *
 * Prices returned by PricingEngine are FROZEN onto the quote document.
 * If tradenxt-server updates rates tomorrow, this quote's PDF still
 * shows what the buyer was quoted today — no drift, no dispute.
 *
 * Zone is frozen too: the same pincode might map to a different zone
 * in six months (coverage expands, tiers change), but this quote must
 * always show the zone that was in effect when it was issued.
 *
 * Live prices only appear in NEW quotes generated after the change.
 * There is no public price-band feed anywhere — leadership dropped that
 * feature; exact prices only leave the server via the emailed PDF.
 */

import { randomUUID } from 'node:crypto'
import type { RfqStartRequest } from '../../shared/api-contracts.js'
import type { PricedQuote } from './pdfRenderer.js'
import { renderProposalPdf } from './pdfRenderer.js'
import { ensureLeadCustomer, calculatePricing } from './tradenxtClient.js'
import { resolveZoneForPincode } from './zoneResolver.js'
import { sendQuotationMail, buildQuotationMail } from './mailer.js'
import { enqueueMail } from './mailQueue.js'
import { mongoStatus } from '../db/mongo.js'
import { nextSequence } from '../db/models/Counter.js'
import { RfqQuote } from '../db/models/RfqQuote.js'

export interface QuoteOrchestratorResult {
  quoteRef: string
  decision: 'auto' | 'hold'
  reviewEtaHours: number
  quote: PricedQuote
}

/**
 * Fallback sequence for stub mode only (no Mongo).
 *
 * The real sequence is the durable `counter` collection. This exists so
 * the credential-free dev flow still produces a quoteRef; it is never
 * used when Mongo is connected, and nothing is persisted in that mode
 * anyway, so it cannot collide with a stored quote.
 */
let stubCounter = 100

/**
 * Allocate the next quote reference.
 *
 * Backed by an atomic Mongo counter, so a restart, a redeploy or a second
 * replica cannot reissue a ref that already exists. This used to be an
 * in-process integer, which meant the first quote after every restart
 * collided with the unique index on rfqQuote.quoteRef and 500'd
 * /rfq/verify with the buyer's OTP already spent.
 */
async function nextQuoteRef(): Promise<string> {
  const seq = mongoStatus.connected
    ? await nextSequence('quoteRef')
    : (stubCounter += 1)
  return `TXQ-${new Date().getUTCFullYear()}-${String(seq).padStart(5, '0')}`
}

export async function runQuoteOrchestrator(
  payload: RfqStartRequest
): Promise<QuoteOrchestratorResult> {
  // 1. Customer on-the-fly. Same email → same Customer id on later visits.
  const customer = await ensureLeadCustomer({
    companyName: payload.contact.companyName,
    email: payload.contact.email,
    mobile: payload.contact.mobile,
    industry: payload.contact.industry,
  })

  // 2. Zone resolution. tradenxt-server doesn't model zones (confirmed
  //    with maintainer), so this stays on our side. Resolved BEFORE the
  //    pricing call so the zoneId can be frozen onto the quote — a
  //    re-quote from the same pincode months later must show the same
  //    zone that was in effect at issue.
  const zoneId = await resolveZoneForPincode(payload.deliveryPincode)

  // 3. Real pricing from tradenxt-server. We never do math here.
  //    tradenxt-server needs the raw pincode for its own freight/regional
  //    logic; our zoneId isn't sent because tradenxt-server doesn't know
  //    about zones — it's purely for our audit trail.
  const priced = await calculatePricing({
    customerId: customer.id,
    lines: payload.lines,
    deliveryPincode: payload.deliveryPincode,
  })

  // 4. Release gate. Simple threshold for now — swap for real rules later.
  //    TODO: check new-buyer flag, product mix, out-of-zone, etc.
  const HOLD_THRESHOLD_INR = 500_000
  const decision: 'auto' | 'hold' =
    priced.grandTotal > HOLD_THRESHOLD_INR ? 'hold' : 'auto'

  // 5. Freeze into our PricedQuote shape for persistence + PDF.
  const quoteRef = await nextQuoteRef()
  const now = new Date()
  const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

  const quote: PricedQuote = {
    quoteRef,
    createdAt: now.toISOString(),
    validUntil: validUntil.toISOString(),
    buyer: {
      companyName: payload.contact.companyName,
      email: payload.contact.email,
      mobile: payload.contact.mobile,
      industry: payload.contact.industry,
      deliveryState: payload.deliveryState,
      deliveryPincode: payload.deliveryPincode,
    },
    zoneId,
    lines: priced.lines.map((l) => ({
      itemCode: l.itemCode,
      name: l.name,
      qty: l.qty,
      uom: l.uom,
      unitPrice: l.unitPrice,
      lineSubtotal: l.lineSubtotal,
      gstRate: l.gstRate,
      gstAmount: l.gstAmount,
      lineTotal: l.lineTotal,
      pricingRuleVersion: l.pricingRuleVersion,
      // Catalogue detail. Frozen onto the quote with everything else —
      // the PDF is rendered from the stored quote (admin re-render, mail
      // retry), so dropping these here would mean a reprint years later
      // silently loses the HSN code and description it was issued with.
      brand: l.brand,
      category: l.category,
      categoryId: l.categoryId,
      unit: l.unit,
      packSize: l.packSize,
      packLabel: l.packLabel,
      packUom: l.packUom,
      hsnCode: l.hsnCode,
      description: l.description,
      mrp: l.mrp,
    })),
    subtotal: priced.subtotal,
    totalGst: priced.totalGst,
    grandTotal: priced.grandTotal,
    currency: priced.currency,
  }

  // Persist the frozen quote before returning. Status on insert:
  //   auto → 'pending_delivery' (deliverQuote flips it to 'delivered')
  //   hold → 'held'             (admin panel approves/rejects later)
  // Skipped in stub mode (no Mongo) — the flow still returns the quote.
  if (mongoStatus.connected) {
    await RfqQuote.create({
      _id: randomUUID(),
      quoteRef: quote.quoteRef,
      customerId: customer.id,
      createdAt: now,
      validUntil,
      buyer: quote.buyer,
      zoneId: quote.zoneId,
      lines: quote.lines,
      subtotal: quote.subtotal,
      totalGst: quote.totalGst,
      grandTotal: quote.grandTotal,
      currency: quote.currency,
      decision,
      status: decision === 'hold' ? 'held' : 'pending_delivery',
    })
  }

  return {
    quoteRef,
    decision,
    reviewEtaHours: 24,
    quote,
  }
}

// ─── Delivery ────────────────────────────────────────────────

/**
 * Render the quotation PDF and email it to the buyer.
 *
 * Called from the controller on the `auto` release path, and from the
 * admin panel once a `hold` is approved. Kept separate from
 * runQuoteOrchestrator so the release gate can defer delivery without
 * re-running the pricing flow.
 *
 * Gap #3: a send failure does NOT throw. By the time we get here the OTP
 * is spent and the quote is frozen, so throwing would 500 a request the
 * buyer cannot usefully retry. Instead the message is parked on the mail
 * queue and a worker keeps trying; the buyer is told the quotation is on
 * its way. `delivered: false` lets the caller word that honestly.
 *
 * PDF rendering failures still throw — that's our bug, not the provider's,
 * and there is nothing to queue.
 */
export async function deliverQuote(
  quote: PricedQuote
): Promise<{ delivered: boolean }> {
  const pdfBytes = await renderProposalPdf(quote)
  const mail = {
    to: quote.buyer.email,
    companyName: quote.buyer.companyName,
    quoteRef: quote.quoteRef,
    pdfBytes,
    validUntil: quote.validUntil,
  }

  try {
    await sendQuotationMail(mail)
    // Mark delivered once the mailer returns successfully (Package A).
    if (mongoStatus.connected) {
      await RfqQuote.updateOne(
        { quoteRef: quote.quoteRef },
        { $set: { status: 'delivered', deliveredAt: new Date() } }
      )
    }
    return { delivered: true }
  } catch (err) {
    await enqueueMail({
      // quoteRef is our public quote id — the same handle the buyer and
      // the admin panel use, so a queued job is traceable from either.
      quoteId: quote.quoteRef,
      mail: buildQuotationMail(mail),
      lastError: (err as Error).message,
    })
    return { delivered: false }
  }
}
