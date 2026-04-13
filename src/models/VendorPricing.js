const mongoose = require('mongoose');

const vendorPricingSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  
  // Product or Category Reference
  referenceType: {
    type: String,
    enum: ['product', 'category'],
    required: true
  },
  
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  },
  
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  },
  
  // Pricing Details
  basePrice: {
    type: Number,
    required: true,
    min: 0
  },
  
  discountPercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  
  finalPrice: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Minimum Order Quantity
  moq: {
    type: Number,
    default: 1,
    min: 1
  },
  
  // Lead Time (in days)
  leadTimeDays: {
    type: Number,
    required: true,
    min: 1
  },
  
  // Validity Period
  validFrom: {
    type: Date,
    required: true,
    default: Date.now
  },
  
  validTo: {
    type: Date,
    required: true
  },
  
  // Active Status
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Notes
  notes: String,
  
  // Created By
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Calculate final price before save
vendorPricingSchema.pre('save', function(next) {
  if (this.isModified('basePrice') || this.isModified('discountPercent')) {
    this.finalPrice = this.basePrice * (1 - this.discountPercent / 100);
  }
  next();
});

// Validate that either productId or categoryId is provided
vendorPricingSchema.pre('validate', function(next) {
  if (this.referenceType === 'product' && !this.productId) {
    return next(new Error('productId is required when referenceType is product'));
  }
  if (this.referenceType === 'category' && !this.categoryId) {
    return next(new Error('categoryId is required when referenceType is category'));
  }
  next();
});

// Indexes
vendorPricingSchema.index({ vendorId: 1, isActive: 1 });
vendorPricingSchema.index({ productId: 1, isActive: 1 });
vendorPricingSchema.index({ categoryId: 1, isActive: 1 });
vendorPricingSchema.index({ validFrom: 1, validTo: 1 });

// Method to check if pricing is currently valid
vendorPricingSchema.methods.isCurrentlyValid = function() {
  const now = new Date();
  return this.isActive && now >= this.validFrom && now <= this.validTo;
};

// Static method to get active pricing for a product/category
vendorPricingSchema.statics.getActivePricing = async function(vendorId, referenceType, referenceId) {
  const now = new Date();
  const query = {
    vendorId,
    referenceType,
    isActive: true,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  };
  
  if (referenceType === 'product') {
    query.productId = referenceId;
  } else {
    query.categoryId = referenceId;
  }
  
  return this.findOne(query).sort({ createdAt: -1 });
};

module.exports = mongoose.model('VendorPricing', vendorPricingSchema);
