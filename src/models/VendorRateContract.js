const mongoose = require('mongoose');

const contractItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  lockedPrice: {
    type: Number,
    required: true,
    min: 0
  },
  unit: {
    type: String,
    default: 'pcs',
    trim: true
  },
  hsnCode: { type: String, trim: true },
  gstRate: {
    type: Number,
    default: 18,
    min: 0,
    max: 100
  },
  moq: {
    type: Number,
    default: 1,
    min: 1
  },
  // City-wise locked prices for this item
  cityPricing: [{
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 }
  }]
}, { _id: true });

const vendorRateContractSchema = new mongoose.Schema({
  // Auto-generated contract number
  contractNumber: {
    type: String,
    unique: true
  },

  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },

  // Contract metadata
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },

  // Contract items with locked pricing
  items: [contractItemSchema],

  // Validity
  validFrom: {
    type: Date,
    required: true
  },
  validTo: {
    type: Date,
    required: true
  },

  // Versioning
  version: {
    type: Number,
    default: 1,
    min: 1
  },
  parentContractId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VendorRateContract',
    default: null
  },
  revisionNotes: {
    type: String,
    trim: true
  },

  // Payment & delivery terms
  paymentTerms: {
    type: String,
    enum: ['Net 15', 'Net 30', 'Net 45', 'Net 60', 'Advance', 'COD'],
    default: 'Net 30'
  },
  deliveryTerms: {
    type: String,
    trim: true
  },
  defaultLeadTimeDays: {
    type: Number,
    default: 7,
    min: 1
  },

  // Status
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'active', 'expired', 'terminated', 'superseded'],
    default: 'draft'
  },

  // Expiry alert tracking
  expiryAlertSent: {
    thirtyDay: { type: Boolean, default: false },
    fifteenDay: { type: Boolean, default: false },
    sevenDay: { type: Boolean, default: false }
  },

  // Audit
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  approvedAt: {
    type: Date,
    default: null
  },
  terminatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  terminatedAt: {
    type: Date,
    default: null
  },
  terminationReason: {
    type: String,
    trim: true
  },

  notes: { type: String, trim: true }
}, { timestamps: true });

// Auto-generate contract number
vendorRateContractSchema.pre('save', async function(next) {
  if (!this.contractNumber) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('VendorRateContract').countDocuments();
    this.contractNumber = `RC-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

// Indexes
vendorRateContractSchema.index({ vendorId: 1, status: 1 });
vendorRateContractSchema.index({ contractNumber: 1 });
vendorRateContractSchema.index({ status: 1, validTo: 1 });
vendorRateContractSchema.index({ 'items.productId': 1 });
vendorRateContractSchema.index({ parentContractId: 1 });

// Get locked price for a product + city
vendorRateContractSchema.methods.getLockedPrice = function(productId, city) {
  const item = this.items.find(
    i => i.productId.toString() === productId.toString()
  );
  if (!item) return null;

  // Check city override first
  if (city && item.cityPricing.length > 0) {
    const cityMatch = item.cityPricing.find(
      cp => cp.city.toLowerCase() === city.toLowerCase()
    );
    if (cityMatch) return { price: cityMatch.price, gstRate: item.gstRate, unit: item.unit, hsnCode: item.hsnCode, moq: item.moq };
  }

  return { price: item.lockedPrice, gstRate: item.gstRate, unit: item.unit, hsnCode: item.hsnCode, moq: item.moq };
};

// Check if currently valid and active
vendorRateContractSchema.methods.isCurrentlyValid = function() {
  const now = new Date();
  return this.status === 'active' && now >= this.validFrom && now <= this.validTo;
};

// Static: find active contract for vendor + product
vendorRateContractSchema.statics.getActiveContract = async function(vendorId, productId) {
  const now = new Date();
  return this.findOne({
    vendorId,
    status: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now },
    'items.productId': productId
  }).sort({ version: -1 });
};

// Static: find all active contracts for a vendor
vendorRateContractSchema.statics.getVendorContracts = async function(vendorId) {
  const now = new Date();
  return this.find({
    vendorId,
    status: 'active',
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).populate('items.productId', 'name sku').sort({ createdAt: -1 });
};

// Static: find contracts expiring soon (for cron job alerts)
vendorRateContractSchema.statics.getExpiringContracts = async function(daysAhead) {
  const now = new Date();
  const futureDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  return this.find({
    status: 'active',
    validTo: { $gte: now, $lte: futureDate }
  }).populate('vendorId', 'companyName contactPerson');
};

module.exports = mongoose.model('VendorRateContract', vendorRateContractSchema);
