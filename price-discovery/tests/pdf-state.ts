// Verify deliveryState flows from RFQ payload → orchestrator → PricedQuote → PDF
import { writeFileSync } from 'node:fs'
import { renderProposalPdf, type PricedQuote } from '../src/services/pdfRenderer.ts'

const quote: PricedQuote = {
  quoteRef: 'TXQ-2026-STATE01',
  createdAt: '2026-09-15T10:30:00Z',
  validUntil: '2026-10-15T10:30:00Z',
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

const bytes = await renderProposalPdf(quote)
writeFileSync('/tmp/state-test.pdf', bytes)
console.log(`Wrote /tmp/state-test.pdf (${bytes.byteLength} bytes)`)
console.log(`Buyer state: ${quote.buyer.deliveryState}`)
console.log(`Buyer pincode: ${quote.buyer.deliveryPincode}`)
console.log(`Expected buyer-block "Delivery" row value: "${quote.buyer.deliveryState}, ${quote.buyer.deliveryPincode}"`)
