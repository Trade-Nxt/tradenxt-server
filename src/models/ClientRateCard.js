const mongoose = require('mongoose');

const clientRateCardSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },

  // Negotiated price shown to this client on the web portal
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
  hsnCode: { type: String, trim: true },
  gstRate: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
    default: 18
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

  isActive: {
    type: Boolean,
    default: true
  },
  notes: { type: String, trim: true },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

clientRateCardSchema.index({ customerId: 1, productId: 1, isActive: 1 });
clientRateCardSchema.index({ customerId: 1, isActive: 1 });
clientRateCardSchema.index({ productId: 1, isActive: 1 });
clientRateCardSchema.index({ validFrom: 1, validTo: 1 });

clientRateCardSchema.methods.isCurrentlyValid = function () {
  const now = new Date();
  return this.isActive && now >= this.validFrom && now <= this.validTo;
};

clientRateCardSchema.statics.getActiveRateCard = async function (customerId, productId) {
  const now = new Date();
  return this.findOne({
    customerId,
    productId,
    isActive: true,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).sort({ createdAt: -1 });
};

clientRateCardSchema.statics.getCustomerRateCards = async function (customerId) {
  const now = new Date();
  return this.find({
    customerId,
    isActive: true,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).populate('productId', 'name sku categoryId');
};

module.exports = mongoose.model('ClientRateCard', clientRateCardSchema);
