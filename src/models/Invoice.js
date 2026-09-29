const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: {
    type: String,
    unique: true,
    required: false
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: false
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: false
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  invoiceDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  dueDate: {
    type: Date,
    required: true
  },
  amount: {
    type: Number,
    required: true,
    default: 0
  },
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    sku: String,
    name: String,
    quantity: Number,
    unitPrice: Number,
    discountAmount: Number,
    taxableAmount: Number,
    gstRate: Number,
    gstAmount: Number,
    totalAmount: Number,
    challanNumber: { type: String, default: '' }
  }],
  totals: {
    subtotal: Number,
    totalDiscount: Number,
    taxableAmount: Number,
    gstTotal: Number,
    grandTotal: Number
  },
  status: {
    type: String,
    enum: ['draft', 'sent', 'paid', 'overdue', 'settled', 'cancelled'],
    default: 'draft'
  },
  paymentTerms: {
    type: String,
    enum: ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60'],
    default: 'Net 30'
  },
  notes: {
    type: String,
    default: ''
  },
  generatedBy: {
    type: mongoose.Schema.Types.Mixed,  // Allow both ObjectId and string (for hardcoded admin)
    ref: 'User',
    required: true
  },
  deliveryChallanNumber: {
    type: String,
    default: null
  },
  invoiceType: {
    type: String,
    enum: ['single', 'combined', 'consolidated'],
    default: 'single'
  },
  orderIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  }],
  challans: [{
    challanId:     { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryChallan' },
    challanNumber: { type: String },
    challanDate:   { type: Date },
    orderId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Order' }
  }],
  billingPeriod: {
    startDate: { type: Date, default: null },
    endDate:   { type: Date, default: null }
  },
  billingAddress: {
    branchName:   { type: String, default: '' },
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city:         { type: String, default: '' },
    state:        { type: String, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' },
    gstin:        { type: String, default: '' },
    gstTradeName: { type: String, default: '' }
  },
  shippingAddress: {
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city:         { type: String, default: '' },
    state:        { type: String, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' }
  },
  paidAt: {
    type: Date,
    default: null
  },

  // Force-closure fields
  forceClosedDueToSettingChange: {
    type: Boolean,
    default: false
  },
  closureReason: {
    type: String,
    default: null
  },

  // Vendor-created invoice fields
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null
  },
  vendorOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VendorOrder',
    default: null
  },
  isVendorInvoice: {
    type: Boolean,
    default: false
  },

  // Zoho Books ERP sync
  zohoSyncStatus: {
    type: String,
    enum: ['pending', 'synced', 'failed', 'not_applicable'],
    default: 'not_applicable'
  },
  zohoInvoiceId: {
    type: String,
    default: null
  },

  // ── Supplier Invoice (OCR) ──────────────────────────────────────────────────
  // Raw structured output from billParserService after vendor uploads their invoice
  supplierInvoiceRaw: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  // Accuracy object returned by calculateAccuracy(): { score, tier, breakdown }
  supplierInvoiceAccuracy: {
    score:     { type: Number, default: null },
    tier:      { type: String, enum: ['High', 'Medium', 'Low'], default: null },
    breakdown: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  // S3 URL of the uploaded supplier invoice file
  supplierInvoiceFileUrl: {
    type: String,
    default: null
  },
  // When the vendor uploaded the supplier invoice
  supplierInvoiceUploadedAt: {
    type: Date,
    default: null
  },

  // ── 3-Way Match ──────────────────────────────────────────────────────────────
  threeWayMatch: {
    // Overall match outcome
    status: {
      type: String,
      enum: ['pending', 'matched', 'mismatched', 'partial', 'pending_review', 'approved', 'rejected'],
      default: 'pending'
    },
    matchedAt:  { type: Date, default: null },
    matchScore: { type: Number, default: 0, min: 0, max: 100 },

    // Header-level and fraud flags raised during matching
    flags: [{
      code: {
        type: String,
        enum: [
          // Header flags
          'LOW_OCR_CONFIDENCE',
          'DUPLICATE_INVOICE',
          'NO_VALID_PO',
          'SUPPLIER_MISMATCH',
          'NO_GRN',
          'CURRENCY_MISMATCH',
          'PO_OVER_BILLED',
          'INVOICE_BEFORE_GRN',
          'TOTAL_MISMATCH',
          'EXCESS_CHARGES',
          // Line-level flags
          'UNORDERED_ITEM',
          'QTY_VARIANCE',
          'PRICE_VARIANCE',
          'MATH_ERROR',
          'TAX_ERROR',
          // Fraud flags
          'SPLIT_INVOICING',
          'BANK_DETAIL_CHANGE',
          'PRICE_CREEP',
          'GSTIN_MISMATCH',
          'NEW_SUPPLIER_HIGH_VALUE'
        ]
      },
      severity: {
        type: String,
        enum: ['info', 'warning', 'critical'],
        default: 'warning'
      },
      message:      { type: String, default: '' },
      // Which field / item triggered this flag
      field:        { type: String, default: null },
      itemName:     { type: String, default: null },
      // The three values being compared (null when not applicable)
      orderValue:   { type: mongoose.Schema.Types.Mixed, default: null },
      challanValue: { type: mongoose.Schema.Types.Mixed, default: null },
      invoiceValue: { type: mongoose.Schema.Types.Mixed, default: null }
    }],

    // Per-line matching results
    lineResults: [{
      itemName:     { type: String },
      hsnCode:      { type: String, default: null },
      // AUTO_MATCHED | MATCHED_WITH_VARIANCE | EXCEPTION
      lineStatus:   { type: String, default: 'EXCEPTION' },
      reasonCode:   { type: String, default: null },
      orderQty:     { type: Number, default: null },
      challanQty:   { type: Number, default: null },
      invoiceQty:   { type: Number, default: null },
      orderPrice:   { type: Number, default: null },
      invoicePrice: { type: Number, default: null },
      priceDelta:   { type: Number, default: null },
      taxRate:      { type: Number, default: null },
      expectedTax:  { type: Number, default: null }
    }],

    // Legacy discrepancies array — kept for backward compatibility with existing data
    discrepancies: [{
      field:        String,
      itemName:     String,
      orderValue:   mongoose.Schema.Types.Mixed,
      challanValue: mongoose.Schema.Types.Mixed,
      invoiceValue: mongoose.Schema.Types.Mixed,
      severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'warning' }
    }],

    // Human review / override audit trail
    reviewedBy:     { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
    reviewedAt:     { type: Date, default: null },
    reviewAction:   { type: String, enum: ['approve', 'reject', 'override'], default: null },
    overrideReason: { type: String, default: null },

    // Immutable log of every override / correction applied
    auditLog: [{
      action:          { type: String },
      performedBy:     { type: mongoose.Schema.Types.Mixed, ref: 'User' },
      performedAt:     { type: Date, default: Date.now },
      reason:          { type: String, default: '' },
      correctedFields: { type: mongoose.Schema.Types.Mixed, default: null }
    }]
  }
}, {
  timestamps: true
});

// Auto-generate invoice number with retry on duplicate
invoiceSchema.pre('save', async function(next) {
  if (!this.invoiceNumber) {
    const year = new Date().getFullYear();
    const prefix = this.invoiceType === 'consolidated' ? 'NET' : this.isVendorInvoice ? 'VND' : 'INV';
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('Invoice').countDocuments({ invoiceNumber: new RegExp(`^${prefix}-`) });
      const candidate = `${prefix}-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('Invoice').exists({ invoiceNumber: candidate });
      if (!exists) { this.invoiceNumber = candidate; break; }
    }
    if (!this.invoiceNumber) {
      this.invoiceNumber = `${this.invoiceType === 'consolidated' ? 'NET' : 'INV'}-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

invoiceSchema.index({ customerId: 1, status: 1 });
invoiceSchema.index({ orderId: 1 });
// invoiceNumber index is already created by unique: true in schema definition
invoiceSchema.index({ createdAt: -1 });
invoiceSchema.index({ 'threeWayMatch.status': 1 });
invoiceSchema.index({ vendorId: 1, 'supplierInvoiceRaw.invoice_number': 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
