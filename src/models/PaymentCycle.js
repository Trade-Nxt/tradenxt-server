const mongoose = require('mongoose');

const paymentCycleSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  paymentTerms: {
    type: String,
    enum: ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60'],
    required: true
  },
  cycleStart: {
    type: Date,
    required: true
  },
  cycleEnd: {
    type: Date,
    required: true
  },
  dueDate: {
    type: Date,
    required: true
  },
  invoices: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice'
  }],
  totalAmount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['open', 'due', 'overdue', 'paid'],
    default: 'open'
  },
  paidAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

paymentCycleSchema.index({ customerId: 1, vendorId: 1, status: 1 });
paymentCycleSchema.index({ dueDate: 1, status: 1 });

module.exports = mongoose.model('PaymentCycle', paymentCycleSchema);
