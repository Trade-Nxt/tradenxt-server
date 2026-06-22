const mongoose = require('mongoose');

const clientPaymentSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  invoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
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
  notes: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

clientPaymentSchema.index({ customerId: 1, status: 1 });
clientPaymentSchema.index({ orderId: 1 });
clientPaymentSchema.index({ status: 1, dueDate: 1 });

module.exports = mongoose.model('ClientPayment', clientPaymentSchema);
