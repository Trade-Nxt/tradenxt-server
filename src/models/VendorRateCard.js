const mongoose = require('mongoose');

const vendorRateCardSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },

  // Negotiated price between TradeNXT and vendor
  basePrice: {
    type: Number,
    required: true,
    min: 0
  },
  unit: {
    type: String,
    required: true,
    trim: true,
    default: 'pcs'
  },
  currency: {
    type: String,
    default: 'INR'
  },

  // Tax
  hsnCode: { type: String, trim: true },
  gstRate: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
    default: 18
  },

  // MOQ & lead time
  moq: {
    type: Number,
    default: 1,
    min: 1
  },
  leadTimeDays: {
    type: Number,
    default: 7,
    min: 1
  },

  // Validity
  validFrom: {
    type: Date,
    required: true,
    default: Date.now
  },
  validTo: {
    type: Date,
    required: true
  },

  // Status: active or inactive (admin-controlled, no approval flow)
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },

  notes: { type: String, trim: true },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

vendorRateCardSchema.index({ vendorId: 1, productId: 1, status: 1 });
vendorRateCardSchema.index({ productId: 1, status: 1 });
vendorRateCardSchema.index({ validFrom: 1, validTo: 1 });

// Check if currently valid
vendorRateCardSchema.methods.isCurrentlyValid = function () {
  const now = new Date();
  return this.status === 'active' && now >= this.validFrom && now <= this.validTo;
};

// Static: get active rate card for vendor + product
vendorRateCardSchema.statics.getActiveRateCard = async function (vendorId, productId) {
  const now = new Date();
  return this.findOne({
    vendorId,
    productId,
    status: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).sort({ createdAt: -1 });
};

// Static: get all active rate cards for a vendor
vendorRateCardSchema.statics.getVendorRateCards = async function (vendorId) {
  const now = new Date();
  return this.find({
    vendorId,
    status: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).populate('productId', 'name sku categoryId');
};

module.exports = mongoose.model('VendorRateCard', vendorRateCardSchema);
