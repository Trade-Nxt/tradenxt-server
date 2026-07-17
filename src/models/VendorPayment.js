const mongoose = require('mongoose');

const vendorPaymentSchema = new mongoose.Schema({
  settlementNumber: {
    type: String,
    unique: true
  },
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

// Auto-generate settlement number with retry on duplicate
vendorPaymentSchema.pre('save', async function(next) {
  if (!this.settlementNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('VendorPayment').countDocuments();
      const candidate = `SET-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('VendorPayment').exists({ settlementNumber: candidate });
      if (!exists) { this.settlementNumber = candidate; break; }
    }
    if (!this.settlementNumber) {
      this.settlementNumber = `SET-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

module.exports = mongoose.model('VendorPayment', vendorPaymentSchema);
