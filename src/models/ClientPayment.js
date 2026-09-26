const mongoose = require('mongoose');

// Counter model for atomic sequence generation — registered once at module load
const Counter = mongoose.models.Counter ||
  mongoose.model('Counter', new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }), 'counters');

const clientPaymentSchema = new mongoose.Schema({
  paymentNumber: {
    type: String,
    unique: true
  },
  // One payment per consolidated invoice — covers all orders in that cycle
  consolidatedInvoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
    required: true
  },
  orderIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  }],
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  // Amounts
  vendorPrice: {
    type: Number,
    required: true,
    min: 0
  },
  marginApplied: {
    type: Number,
    required: true,
    min: 0
  },
  tradeNxtPrice: {
    type: Number,
    required: true,
    min: 0
  },
  gstAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  totalDue: {
    type: Number,
    required: true,
    min: 0
  },
  // Status
  status: {
    type: String,
    enum: ['pending', 'invoiced', 'paid', 'overdue'],
    default: 'pending'
  },
  dueDate: {
    type: Date,
    default: null
  },
  paidAt: {
    type: Date,
    default: null
  },
  paymentReference: {
    type: String,
    default: null
  },
  proofOfPayment: {
    fileName: { type: String, default: null },
    filePath: { type: String, default: null },
    url:      { type: String, default: null },
    uploadedAt: { type: Date, default: null }
  },
  notes: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

clientPaymentSchema.index({ customerId: 1, status: 1 });
clientPaymentSchema.index({ consolidatedInvoiceId: 1 }, { unique: true });
clientPaymentSchema.index({ orderIds: 1 });
clientPaymentSchema.index({ status: 1, dueDate: 1 });

// Auto-generate payment number atomically using a counter document
clientPaymentSchema.pre('save', async function(next) {
  if (!this.paymentNumber) {
    const year = new Date().getFullYear();
    const counter = await Counter.findOneAndUpdate(
      { _id: `clientPayment_${year}` },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    this.paymentNumber = `BILL-${year}-TNXT-${String(counter.seq).padStart(8, '0')}`;
  }
  next();
});

module.exports = mongoose.model('ClientPayment', clientPaymentSchema);
