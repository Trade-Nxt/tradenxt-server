const mongoose = require('mongoose');

const vendorRateCardSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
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

  // City-wise price overrides
  cityPricing: [{
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 }
  }],

  // Bulk quantity slabs
  bulkSlabs: [{
    minQty: { type: Number, required: true, min: 1 },
    maxQty: { type: Number, default: null }, // null = unlimited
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

  // Status / approval
  approvalStatus: {
    type: String,
    enum: ['active', 'inactive', 'pending_approval', 'rejected'],
    default: 'pending_approval'
  },
  approvalNote: { type: String, trim: true },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: { type: Date },
  notes: { type: String, trim: true },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

// Compound unique: one active rate card per vendor+customer+product at a time
vendorRateCardSchema.index({ vendorId: 1, customerId: 1, productId: 1, approvalStatus: 1 });
vendorRateCardSchema.index({ vendorId: 1, customerId: 1, approvalStatus: 1 });
vendorRateCardSchema.index({ customerId: 1, approvalStatus: 1 });
vendorRateCardSchema.index({ productId: 1, approvalStatus: 1 });
vendorRateCardSchema.index({ validFrom: 1, validTo: 1 });

// Sort bulk slabs by minQty before save
vendorRateCardSchema.pre('save', function(next) {
  if (this.bulkSlabs && this.bulkSlabs.length > 0) {
    this.bulkSlabs.sort((a, b) => a.minQty - b.minQty);
  }
  next();
});

// Get effective price for a city + quantity
vendorRateCardSchema.methods.getEffectivePrice = function(city, quantity) {
  let price = this.basePrice;

  // Check city override
  if (city) {
    const cityOverride = this.cityPricing.find(
      cp => cp.city.toLowerCase() === city.toLowerCase()
    );
    if (cityOverride) price = cityOverride.price;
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
vendorRateCardSchema.methods.isCurrentlyValid = function() {
  const now = new Date();
  return this.approvalStatus === 'active' && now >= this.validFrom && now <= this.validTo;
};

// Static: get active rate card for vendor + customer + product
vendorRateCardSchema.statics.getActiveRateCard = async function(vendorId, customerId, productId) {
  const now = new Date();
  const filter = {
    vendorId,
    productId,
    approvalStatus: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now }
  };
  if (customerId) filter.customerId = customerId;
  return this.findOne(filter).sort({ createdAt: -1 });
};

// Static: get all active rate cards for a vendor
vendorRateCardSchema.statics.getVendorRateCards = async function(vendorId, customerId) {
  const now = new Date();
  const filter = {
    vendorId,
    approvalStatus: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now }
  };
  if (customerId) filter.customerId = customerId;
  return this.find(filter).populate('productId', 'name sku categoryId');
};

module.exports = mongoose.model('VendorRateCard', vendorRateCardSchema);
