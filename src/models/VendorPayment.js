const mongoose = require('mongoose');

const vendorPaymentSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  vendorOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VendorOrder',
    default: null
  },
  // Amounts
  vendorPrice: {
    type: Number,
    required: true,
    min: 0
  },
  platformFeePercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  platformFeeAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  netPayable: {
    type: Number,
    required: true,
    min: 0
  },
  gstOnFee: {
    type: Number,
    default: 0,
    min: 0
  },
  // Status
  status: {
    type: String,
    enum: ['pending', 'delivery_confirmed', 'settled', 'on_hold'],
    default: 'pending'
  },
  settlementDate: {
    type: Date,
    default: null
  },
  settledAt: {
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

vendorPaymentSchema.index({ vendorId: 1, status: 1 });
vendorPaymentSchema.index({ orderId: 1 });
vendorPaymentSchema.index({ status: 1, settlementDate: 1 });

module.exports = mongoose.model('VendorPayment', vendorPaymentSchema);
