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
    required: true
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
    totalAmount: Number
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
    enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled'],
    default: 'draft'
  },
  paymentTerms: {
    type: String,
    enum: ['Net 15', 'Net 30', 'Net 45', 'Net 60'],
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
  paidAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Auto-generate invoice number
invoiceSchema.pre('save', async function(next) {
  if (!this.invoiceNumber) {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const count = await mongoose.model('Invoice').countDocuments();
    const sequence = String(count + 1).padStart(5, '0');
    this.invoiceNumber = `INV-${year}-${month}-${sequence}`;
  }
  next();
});

invoiceSchema.index({ customerId: 1, status: 1 });
invoiceSchema.index({ orderId: 1 });
// invoiceNumber index is already created by unique: true in schema definition
invoiceSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
