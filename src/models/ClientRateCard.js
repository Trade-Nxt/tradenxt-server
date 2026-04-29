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

  // Base pricing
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

  // Branch-wise price overrides
  branchPricing: [{
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    price: { type: Number, required: true, min: 0 }
  }],

  // Bulk quantity slabs
  bulkSlabs: [{
    minQty: { type: Number, required: true, min: 1 },
    maxQty: { type: Number, default: null },
    price: { type: Number, required: true, min: 0 }
  }],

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

  // Status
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

// Sort bulk slabs by minQty before save
clientRateCardSchema.pre('save', function(next) {
  if (this.bulkSlabs && this.bulkSlabs.length > 0) {
    this.bulkSlabs.sort((a, b) => a.minQty - b.minQty);
  }
  next();
});

// Get effective price for a branch + quantity
clientRateCardSchema.methods.getEffectivePrice = function(branchId, quantity) {
  let price = this.basePrice;

  // Check branch override
  if (branchId) {
    const branchOverride = this.branchPricing.find(
      bp => bp.branchId.toString() === branchId.toString()
    );
    if (branchOverride) price = branchOverride.price;
  }

  // Check bulk slab
  if (quantity && this.bulkSlabs.length > 0) {
    for (let i = this.bulkSlabs.length - 1; i >= 0; i--) {
      const slab = this.bulkSlabs[i];
      if (quantity >= slab.minQty && (!slab.maxQty || quantity <= slab.maxQty)) {
        price = slab.price;
        break;
      }
    }
  }

  return price;
};

// Check if currently valid
clientRateCardSchema.methods.isCurrentlyValid = function() {
  const now = new Date();
  return this.isActive && now >= this.validFrom && now <= this.validTo;
};

// Static: get active rate card for customer + product
clientRateCardSchema.statics.getActiveRateCard = async function(customerId, productId) {
  const now = new Date();
  return this.findOne({
    customerId,
    productId,
    isActive: true,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).sort({ createdAt: -1 });
};

// Static: get all active rate cards for a customer
clientRateCardSchema.statics.getCustomerRateCards = async function(customerId) {
  const now = new Date();
  return this.find({
    customerId,
    isActive: true,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).populate('productId', 'name sku categoryId');
};

module.exports = mongoose.model('ClientRateCard', clientRateCardSchema);
