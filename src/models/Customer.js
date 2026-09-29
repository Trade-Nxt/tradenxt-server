const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  customerCode: {
    type: String,
    unique: true
  },
  companyName: {
    type: String,
    required: true,
    trim: true
  },
  // Multi-branch support fields
  customerType: {
    type: String,
    enum: ['main_admin', 'branch'],
    default: 'main_admin'
  },
  parentCustomerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  mainAdminId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  clientHandle: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true,
    unique: true,
    match: [/^[a-z0-9-]+$/, 'Client handle can only contain lowercase letters, numbers, and hyphens']
  },
  logoUrl: {
    type: String,
    trim: true,
    default: null
  },
  branchCode: {
    type: String,
    sparse: true,
    uppercase: true
  },
  branchName: {
    type: String,
    trim: true
  },
  // GST fields (branch-specific)
  gstin: {
    type: String,
    trim: true,
    uppercase: true,
    sparse: true,
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format']
  },
  gstStateCode: {
    type: String,
    trim: true
  },
  gstTradeName: {
    type: String,
    trim: true
  },
  // Bill To Address — for invoicing, legally fixed
  billToAddress: {
    addressLine1: { type: String, trim: true, default: '' },
    addressLine2: { type: String, trim: true, default: '' },
    city:         { type: String, trim: true, default: '' },
    state:        { type: String, trim: true, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' }
  },
  // Ship To Address — default delivery address for orders
  shipToAddress: {
    addressLine1: { type: String, trim: true, default: '' },
    addressLine2: { type: String, trim: true, default: '' },
    city:         { type: String, trim: true, default: '' },
    state:        { type: String, trim: true, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' }
  },
  gstNumber: String,
  gstNumbers: [
    {
      number: { type: String, required: false },
      state:  { type: String, required: false }
    }
  ],
  panNumber: String,
  contactDetails: {
    primaryContact: {
      type: String,
      required: true
    },
    email: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: true
    },
    alternatePhone: String
  },
  addresses: {
    billing: {
      street: String,
      city: String,
      state: String,
      pincode: String,
      country: {
        type: String,
        default: 'India'
      }
    },
    shipping: [{
      name: String,
      street: String,
      city: String,
      state: String,
      pincode: String,
      isDefault: {
        type: Boolean,
        default: false
      }
    }]
  },
  locations: [{
    name: {
      type: String,
      required: true
    },
    type: {
      type: String,
      enum: ['plant', 'warehouse', 'office'],
      required: true
    },
    address: {
      street: String,
      city: String,
      state: String,
      pincode: String
    },
    monthlyBudget: {
      type: Number,
      default: 0
    },
    budgetUsed: {
      type: Number,
      default: 0
    },
    budgetPeriod: {
      type: String,
      enum: ['monthly', 'quarterly'],
      default: 'monthly'
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  onboarding: {
    currentStep: {
      type: Number,
      default: 1
    },
    steps: [{
      stepNumber: Number,
      name: String,
      isCompleted: {
        type: Boolean,
        default: false
      },
      completedAt: Date,
      completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    }],
    isCompleted: {
      type: Boolean,
      default: false
    }
  },
  settings: {
    accessModes: [{
      type: String,
      enum: ['web', 'mobile']
    }],
    paymentTerms: {
      type: String,
      enum: ['net_15', 'net_30', 'net_45', 'net_60', 'advance'],
      default: 'net_30'
    },
    approvalRequired: {
      type: Boolean,
      default: true
    },
    maxOrderValue: Number,
    autoApprovalLimit: Number,
    byvEnabled: {
      type: Boolean,
      default: false
    }
  },
  documents: [{
    type: {
      type: String,
      enum: ['gst_certificate', 'pan_card', 'agreement'],
      required: true
    },
    fileName: String,
    filePath: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  // CXO login credentials (multiple allowed per customer)
  // main_admin → opens cxoclientdashboard, branch → opens customerdashboardcxo
  cxoLogins: [{
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String },
    label: { type: String, trim: true, default: '' }
  }],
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

// Virtual field for branches
customerSchema.virtual('branches', {
  ref: 'Customer',
  localField: '_id',
  foreignField: 'parentCustomerId'
});

// Enforce clientHandle required for main_admin on save
customerSchema.pre('validate', function(next) {
  if (this.customerType === 'main_admin' && !this.clientHandle?.trim()) {
    this.invalidate('clientHandle', 'Client handle is required for main clients');
  }
  next();
});

// Auto-extract gstStateCode from GSTIN
customerSchema.pre('save', function(next) {
  if (this.isModified('gstin') && this.gstin) {
    this.gstStateCode = this.gstin.substring(0, 2);
  }
  next();
});

// Auto-generate customer code
customerSchema.pre('save', async function(next) {
  if (!this.customerCode) {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.customerCode = `CUST${timestamp}${random}`;
  }
  
  // Auto-generate branch code for branches
  if (this.customerType === 'branch' && !this.branchCode) {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.branchCode = `BR${timestamp}${random}`;
  }
  
  // Set mainAdminId for branches
  if (this.customerType === 'branch' && this.parentCustomerId && !this.mainAdminId) {
    this.mainAdminId = this.parentCustomerId;
  }
  
  next();
});

// Initialize onboarding steps
customerSchema.pre('save', function(next) {
  if (this.isNew && this.onboarding.steps.length === 0) {
    this.onboarding.steps = [
      { stepNumber: 1, name: 'Company Details' },
      { stepNumber: 2, name: 'Address Information' },
      { stepNumber: 3, name: 'Location Setup' },
      { stepNumber: 4, name: 'User Creation' },
      { stepNumber: 5, name: 'Document Upload' },
      { stepNumber: 6, name: 'Settings Configuration' }
    ];
  }
  next();
});

// Indexes for efficient queries
customerSchema.index({ parentCustomerId: 1 });
customerSchema.index({ mainAdminId: 1 });
// branchCode index is already created by sparse: true in schema definition
customerSchema.index({ customerType: 1 });

// Enable virtuals in JSON
customerSchema.set('toJSON', { virtuals: true });
customerSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Customer', customerSchema);