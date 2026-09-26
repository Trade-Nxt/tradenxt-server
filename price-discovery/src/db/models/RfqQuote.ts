/**
 * rfqQuote — the frozen priced quote (Package A). Source of truth for the PDF.
 *
 * Prices are frozen at issue: PricingEngine's numbers are copied here and
 * never recomputed. The PDF renderer and admin panel read from this document.
 */

import mongoose, { Schema } from 'mongoose'
import { Collections } from '../collections.js'

export type QuoteDecision = 'auto' | 'hold'
export type QuoteStatus =
  | 'pending_delivery'
  | 'delivered'
  | 'held'
  | 'approved'
  | 'rejected'

export interface RfqQuoteLine {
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

  // Catalogue detail. Optional so quotes frozen before these existed
  // still parse — mirrors PricedQuoteLine in pdfRenderer.ts.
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

export interface RfqQuoteDoc {
  _id: string // UUID
  quoteRef: string // TXQ-YYYY-NNNNN
  customerId: string
  createdAt: Date
  validUntil: Date
  buyer: {
    companyName: string
    email: string
    mobile: string
    industry: string
    deliveryState: string
    deliveryPincode: string
  }
  zoneId: string
  lines: RfqQuoteLine[]
  subtotal: number
  totalGst: number
  grandTotal: number
  currency: 'INR'
  decision: QuoteDecision
  status: QuoteStatus
  deliveredAt?: Date
  approvedAt?: Date
  approvedBy?: string
  rejectedAt?: Date
  rejectionReason?: string
}

const LineSchema = new Schema<RfqQuoteLine>(
  {
    itemCode: { type: String, required: true },
    name: { type: String, required: true },
    qty: { type: Number, required: true },
    uom: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    lineSubtotal: { type: Number, required: true },
    gstRate: { type: Number, required: true },
    gstAmount: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
    pricingRuleVersion: { type: String, required: true },

    // Catalogue detail — optional, so quotes frozen before these fields
    // existed still validate. See PricedQuoteLine in pdfRenderer.ts.
    brand: { type: String },
    category: { type: String },
    categoryId: { type: String },
    unit: { type: String },
    packSize: { type: Number },
    packLabel: { type: String },
    packUom: { type: String },
    hsnCode: { type: String },
    description: { type: String },
    mrp: { type: Number },
  },
  { _id: false }
)

const RfqQuoteSchema = new Schema<RfqQuoteDoc>(
  {
    _id: { type: String, required: true },
    quoteRef: { type: String, required: true },
    customerId: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
    validUntil: { type: Date, required: true },
    buyer: {
      companyName: { type: String, required: true },
      email: { type: String, required: true },
      mobile: { type: String, required: true },
      industry: { type: String, required: true },
      deliveryState: { type: String, required: true },
      deliveryPincode: { type: String, required: true },
    },
    zoneId: { type: String, required: true },
    lines: { type: [LineSchema], required: true },
    subtotal: { type: Number, required: true },
    totalGst: { type: Number, required: true },
    grandTotal: { type: Number, required: true },
    currency: { type: String, enum: ['INR'], required: true, default: 'INR' },
    decision: { type: String, enum: ['auto', 'hold'], required: true },
    status: {
      type: String,
      enum: ['pending_delivery', 'delivered', 'held', 'approved', 'rejected'],
      required: true,
    },
    deliveredAt: { type: Date },
    approvedAt: { type: Date },
    approvedBy: { type: String },
    rejectedAt: { type: Date },
    rejectionReason: { type: String },
  },
  { _id: false, versionKey: false, collection: Collections.rfqQuote }
)

RfqQuoteSchema.index({ quoteRef: 1 }, { unique: true })
RfqQuoteSchema.index({ 'buyer.email': 1, createdAt: -1 })
RfqQuoteSchema.index({ status: 1, createdAt: -1 })

export const RfqQuote =
  (mongoose.models[Collections.rfqQuote] as mongoose.Model<RfqQuoteDoc>) ??
  mongoose.model<RfqQuoteDoc>(Collections.rfqQuote, RfqQuoteSchema)
