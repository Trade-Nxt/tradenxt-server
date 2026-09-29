const mongoose = require('mongoose');

const vendorSchema = new mongoose.Schema({
  vendorCode: {
    type: String,
    unique: true
  },
  companyName: {
    type: String,
    required: true,
    trim: true
  },

  vendorHandle: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true,
    unique: true,
    match: [/^[a-z0-9-]+$/, 'Vendor handle can only contain lowercase letters, numbers, and hyphens']
  },
  logoUrl: {
    type: String,
    trim: true,
    default: null
  },
  brandName: {
    type: String,
    trim: true,
    default: null
  },

  distributorBrands: {
    type: [String],
    required: true,
    validate: {
      validator: function(v) { return Array.isArray(v) && v.length > 0; },
      message: 'At least one distributor brand is required'
    }
  },

  // Business Details
  gstin: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  pan: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  msmeNumber: {
    type: String,
    required: true,
    trim: true,
    uppercase: true
  },
  gstStateCode: {
    type: String,
    trim: true
  },
  
  // Contact Details
  contactPerson: {
    name:        { type: String, trim: true, default: '' },
    email:       { type: String, lowercase: true, trim: true, default: '' },
    phone:       { type: String, trim: true, default: '' },
    designation: { type: String, trim: true }
  },

  secondaryContact: {
    name:        { type: String, trim: true, default: '' },
    email:       { type: String, lowercase: true, trim: true, default: '' },
    phone:       { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' }
  },
  
  // Address
  address: {
    addressLine1: { type: String, trim: true },
    city:         { type: String, trim: true },
    state:        { type: String, trim: true },
    pincode:      { type: String, trim: true },
    landmark:     { type: String, trim: true, default: '' },
    country:      { type: String, default: 'India' }
  },

  warehouseAddress: {
    addressLine1: { type: String, trim: true, default: '' },
    city:         { type: String, trim: true, default: '' },
    state:        { type: String, trim: true, default: '' },
    pincode:      { type: String, trim: true, default: '' },
    landmark:     { type: String, trim: true, default: '' },
    country:      { type: String, trim: true, default: 'India' }
  },
  
  // Bank Details
  bankDetails: {
    accountName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    bankName: { type: String, trim: true },
    branch: { type: String, trim: true },
    accountType: { type: String, enum: ['savings', 'current'], default: 'current' }
  },
  
  // Service Details
  categories: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  }],
  
  serviceablePincodes: [String],
  serviceableCities: [String],
  serviceableStates: [String],
  
  // Performance Metrics
  performance: {
    totalOrders: { type: Number, default: 0 },
    completedOrders: { type: Number, default: 0 },
    cancelledOrders: { type: Number, default: 0 },
    rejectedOrders: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    onTimeDeliveryRate: { type: Number, default: 0, min: 0, max: 100 },
    acceptanceRate: { type: Number, default: 0, min: 0, max: 100 },
    slaComplianceRate: { type: Number, default: 0, min: 0, max: 100 },
    vendorScore: { type: Number, default: 50, min: 0, max: 100 }
  },
  
  // Lead Time
  leadTimeDays: {
    type: Number,
    default: 7,
    min: 1
  },
  
  // Payment Terms
  paymentTerms: {
    type: String,
    enum: ['Net 15', 'Net 30', 'Net 45', 'Net 60', 'advance', 'net_15', 'net_30', 'net_45', 'net_60', 'not_decided', 'immediate'],
    default: 'Net 30'
  },

  creditDays: {
    type: Number,
    default: 30
  },

  preferredDeliveryDays: {
    type: [String],
    default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  },

  portalAccess: {
    type: Boolean,
    default: false
  },
  
  // Documents
  documents: [{
    type: {
      type: String,
      enum: ['gst_certificate', 'pan_card', 'cancelled_cheque', 'agreement', 'fssai', 'iso', 'trade_license', 'msme', 'import_export_code', 'other_certification', 'other']
    },
    fileName: String,
    filePath: String,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Status
  status: {
    type: String,
    enum: ['created', 'pending_verification', 'approved', 'active', 'blocked', 'rejected'],
    default: 'created'
  },
  
  verificationNotes: String,
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  verifiedAt: Date,
  
  // BYV: ownership fields — only populated for client-owned (BYV) vendors
  // TradeNXT-managed vendors always have ownerType: 'tradenxt' and ownerClientId: null
  ownerType: {
    type: String,
    enum: ['tradenxt', 'client'],
    default: 'tradenxt'
  },
  ownerClientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },

  isActive: {
    type: Boolean,
    default: true
  },

  // Zoho Books ERP sync
  zohoSyncStatus: {
    type: String,
    enum: ['pending', 'synced', 'failed', 'not_applicable'],
    default: 'not_applicable'
  },
  zohoContactId: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

// Enforce vendorHandle required on save
vendorSchema.pre('validate', function(next) {
  if (!this.vendorHandle?.trim()) {
    this.invalidate('vendorHandle', 'Vendor handle is required');
  }
  next();
});

// Auto-generate vendor code with retry on duplicate
vendorSchema.pre('save', async function(next) {
  if (!this.vendorCode) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('Vendor').countDocuments();
      const candidate = `VEN${String(count + 1 + attempt).padStart(5, '0')}`;
      const exists = await mongoose.model('Vendor').exists({ vendorCode: candidate });
      if (!exists) { this.vendorCode = candidate; break; }
    }
    if (!this.vendorCode) {
      this.vendorCode = `VEN${Date.now().toString().slice(-5)}`;
    }
  }
  
  // Extract GST state code from GSTIN
  if (this.isModified('gstin') && this.gstin) {
    this.gstStateCode = this.gstin.substring(0, 2);
  }
  
  next();
});

// Indexes for efficient queries — vendorCode and gstin already indexed via schema unique:true
vendorSchema.index({ status: 1 });
vendorSchema.index({ isActive: 1 });
vendorSchema.index({ 'contactPerson.email': 1 });
vendorSchema.index({ categories: 1 });
vendorSchema.index({ serviceableCities: 1 });
vendorSchema.index({ serviceableStates: 1 });
vendorSchema.index({ ownerType: 1 });
vendorSchema.index({ ownerClientId: 1 });

module.exports = mongoose.model('Vendor', vendorSchema);
