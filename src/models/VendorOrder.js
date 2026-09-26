const mongoose = require('mongoose');

const vendorOrderSchema = new mongoose.Schema({
  // References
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
  
  // Vendor Order Number (auto-generated)
  vendorOrderNumber: {
    type: String,
    unique: true
  },
  
  // Assigned Items (subset of original order)
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    productName: String,
    sku: String,
    hsnCode: String,
    quantity: Number,
    unit: String,
    unitPrice: Number,
    totalPrice: Number,
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category'
    }
  }],
  
  // Order Value
  totalAmount: {
    type: Number,
    required: true
  },
  
  // Vendor Status
  vendorStatus: {
    type: String,
    enum: ['pending', 'acknowledged', 'accepted', 'rejected', 'packing', 'dispatched', 'delivered', 'cancelled'],
    default: 'pending'
  },
  
  // SLA Timestamps
  assignedAt: {
    type: Date,
    default: Date.now
  },
  acknowledgmentDeadline: Date,
  acknowledgedAt: Date,
  acceptanceDeadline: Date,
  acceptedAt: Date,
  rejectedAt: Date,
  
  // Delivery Dates
  expectedDeliveryDate: Date,
  actualDeliveryDate: Date,
  tatDays: { type: Number, default: null },
  
  // Vendor Notes & Rejection
  vendorNotes: String,
  rejectionReason: {
    type: String,
    enum: ['out_of_stock', 'cannot_meet_timeline', 'price_issue', 'capacity_constraint', 'location_not_serviceable', 'other']
  },
  rejectionDetails: String,
  
  // Timeline (Status History)
  timeline: [{
    status: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    notes: String
  }],
  
  // Documents
  documents: [{
    type: {
      type: String,
      enum: ['vendor_invoice', 'delivery_challan', 'pod', 'grn', 'other']
    },
    fileName: String,
    filePath: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  
  // Delivery Information
  deliveryAddress: {
    branchName: String,
    addressLine1: String,
    addressLine2: String,
    city: String,
    state: String,
    pincode: String,
    country: { type: String, default: 'India' },
    contactPerson: String,
    contactPhone: String
  },
  
  // SLA Status
  slaStatus: {
    type: String,
    enum: ['on_time', 'at_risk', 'breached', 'high_priority', 'auto_accepted'],
    default: 'on_time'
  },
  
  slaBreaches: [{
    type: {
      type: String,
      enum: ['acknowledgment', 'acceptance', 'delivery']
    },
    breachedAt: Date,
    escalationLevel: Number,
    resolved: {
      type: Boolean,
      default: false
    }
  }],
  
  // Performance Tracking
  performanceMetrics: {
    acknowledgmentTime: Number, // in minutes
    acceptanceTime: Number, // in minutes
    fulfillmentTime: Number, // in days
    onTimeDelivery: Boolean
  },
  
  // GRN confirmation — formal timestamp used by the 3-way match INVOICE_BEFORE_GRN check
  grnConfirmedAt: {
    type: Date,
    default: null
  },
  grnConfirmedBy: {
    type: mongoose.Schema.Types.Mixed, // ObjectId or 'system'
    ref: 'User',
    default: null
  },

  // Flags
  isActive: {
    type: Boolean,
    default: true
  },
  isEscalated: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

// Auto-generate vendor order number with retry on duplicate
vendorOrderSchema.pre('save', async function(next) {
  if (!this.vendorOrderNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('VendorOrder').countDocuments();
      const candidate = `VO-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('VendorOrder').exists({ vendorOrderNumber: candidate });
      if (!exists) { this.vendorOrderNumber = candidate; break; }
    }
    if (!this.vendorOrderNumber) {
      this.vendorOrderNumber = `VO-${year}-TNXT-${Date.now()}`;
    }
  }
  
  // Calculate SLA deadlines on creation
  if (this.isNew) {
    this.acknowledgmentDeadline = new Date(this.assignedAt.getTime() + 2 * 60 * 60 * 1000); // 2 hours (Level 1 breach)
    this.acceptanceDeadline = new Date(this.assignedAt.getTime() + 24 * 60 * 60 * 1000); // 24 hours (Level 3 auto-accept)
  }
  
  next();
});

// Add to timeline on status change
vendorOrderSchema.pre('save', function(next) {
  if (this.isModified('vendorStatus')) {
    this.timeline.push({
      status: this.vendorStatus,
      timestamp: new Date(),
      notes: this.vendorNotes
    });
  }
  next();
});

// Indexes for performance
vendorOrderSchema.index({ vendorId: 1, vendorStatus: 1 });
vendorOrderSchema.index({ orderId: 1 });
vendorOrderSchema.index({ assignedAt: 1 });
vendorOrderSchema.index({ slaStatus: 1 });

module.exports = mongoose.model('VendorOrder', vendorOrderSchema);
