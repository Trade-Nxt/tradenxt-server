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
  
  // Business Details
  gstin: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format']
  },
  pan: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    match: [/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format']
  },
  gstStateCode: {
    type: String,
    trim: true
  },
  
  // Contact Details
  contactPerson: {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format']
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    designation: {
      type: String,
      trim: true
    }
  },
  
  // Address
  address: {
    addressLine1: { type: String, trim: true },
    addressLine2: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, default: 'India' }
  },
  
  // Bank Details
  bankDetails: {
    accountName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    bankName: { type: String, trim: true },
    branch: { type: String, trim: true }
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
    slaComplianceRate: { type: Number, default: 0, min: 0, max: 100 }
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
    enum: ['Net 15', 'Net 30', 'Net 45', 'Net 60'],
    default: 'Net 30'
  },
  
  // Documents
  documents: [{
    type: {
      type: String,
      enum: ['gst_certificate', 'pan_card', 'cancelled_cheque', 'agreement', 'other']
    },
    fileName: String,
    filePath: String,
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
  
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Auto-generate vendor code
vendorSchema.pre('save', async function(next) {
  if (!this.vendorCode) {
    const count = await mongoose.model('Vendor').countDocuments();
    this.vendorCode = `VEN${String(count + 1).padStart(5, '0')}`;
  }
  
  // Extract GST state code from GSTIN
  if (this.isModified('gstin') && this.gstin) {
    this.gstStateCode = this.gstin.substring(0, 2);
  }
  
  next();
});

// Indexes for efficient queries
vendorSchema.index({ vendorCode: 1 });
vendorSchema.index({ gstin: 1 });
vendorSchema.index({ status: 1 });
vendorSchema.index({ isActive: 1 });
vendorSchema.index({ 'contactPerson.email': 1 });
vendorSchema.index({ categories: 1 });
vendorSchema.index({ serviceableCities: 1 });
vendorSchema.index({ serviceableStates: 1 });

module.exports = mongoose.model('Vendor', vendorSchema);
