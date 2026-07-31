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

  // 3-Way Match
  threeWayMatch: {
    status: {
      type: String,
      enum: ['pending', 'matched', 'mismatched', 'partial'],
      default: 'pending'
    },
    matchedAt: { type: Date, default: null },
    discrepancies: [{
      field: String,       // e.g. 'quantity', 'price', 'item_missing'
      itemName: String,
      orderValue: mongoose.Schema.Types.Mixed,
      challanValue: mongoose.Schema.Types.Mixed,
      invoiceValue: mongoose.Schema.Types.Mixed,
      severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'warning' }
    }],
    matchScore: { type: Number, default: 0, min: 0, max: 100 }
  }
}, {
  timestamps: true
});

// Auto-generate invoice number with retry on duplicate
invoiceSchema.pre('save', async function(next) {
  if (!this.invoiceNumber) {
    const year = new Date().getFullYear();
    const prefix = this.invoiceType === 'consolidated' ? 'NET' : 'INV';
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

module.exports = mongoose.model('Invoice', invoiceSchema);
