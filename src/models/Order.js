const mongoose = require('mongoose');
const { ORDER_STATUS, APPROVAL_STATUS } = require('../config/constants');

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true
  },
  orderType: {
    type: String,
    enum: ['catalogue', 'adhoc'],
    default: 'catalogue'
  },
  adhocDetails: {
    itemName:           { type: String },
    itemDescription:    { type: String },
    quantity:           { type: Number },
    unit:               { type: String },
    estimatedPrice:     { type: Number, default: null },
    targetPrice:        { type: Number, default: null },
    quotedPrice:        { type: Number, default: null },
    justification:      { type: String },
    urgency:            { type: String, enum: ['normal', 'urgent'], default: 'normal' },
    referenceImageUrl:  { type: String, default: null },
    referenceImageSize:  { type: Number, default: null },
    hsnCode:            { type: String, default: null },
    hsnDescription:     { type: String, default: null },
    gstPercentage:      { type: Number, default: null },
    gstAmount:          { type: Number, default: null },
    grandTotalWithGst:  { type: Number, default: null },
    quoteApprovalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: null
    },
    quoteRejectionReason: { type: String, default: null }
  },
  tempItemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Item',
    default: null
  },
  // Address snapshots — copied from branch at order creation, never updated
  billingAddress: {
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city:         { type: String, default: '' },
    state:        { type: String, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' }
  },
  shippingAddress: {
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city:         { type: String, default: '' },
    state:        { type: String, default: '' },
    pincode:      { type: String, default: '' },
    country:      { type: String, default: 'India' }
  },
  branchGstin: {
    type: String,
    default: ''
  },
  gstTradeName: {
    type: String,
    default: ''
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: false
  },
  // Branch order fields
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  requiresApproval: {
    type: Boolean,
    default: false
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'not_required'],
    default: 'not_required'
  },
  approvedBy: {
    type: mongoose.Schema.Types.Mixed,  // Allow both ObjectId and string (for hardcoded admin)
    ref: 'User',
    default: null
  },
  approvedAt: {
    type: Date,
    default: null
  },
  rejectionReason: {
    type: String,
    default: null
  },
  locationId: {
    type: mongoose.Schema.Types.ObjectId,
    required: false
  },
  placedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    sku: String,
    name: String,
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    unitPrice: {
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
    discountAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    taxableAmount: {
      type: Number,
      required: true,
      min: 0
    },
    gstRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },
    gstAmount: {
      type: Number,
      required: true,
      min: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  totals: {
    subtotal: {
      type: Number,
      required: true,
      min: 0
    },
    totalDiscount: {
      type: Number,
      default: 0,
      min: 0
    },
    taxableAmount: {
      type: Number,
      required: true,
      min: 0
    },
    gstTotal: {
      type: Number,
      required: true,
      min: 0
    },
    grandTotal: {
      type: Number,
      required: true,
      min: 0
    }
  },
  deliveryDetails: {
    type: {
      address: {
        street: String,
        city: String,
        state: String,
        pincode: String
      },
      expectedDate: Date,
      instructions: String
    },
    required: false
  },
  purchaseOrder: {
    number: String,
    document: String, // S3 path
    uploadedAt: Date
  },
  deliveryProof: {
    imageUrl: String,
    fileSize: Number,
    uploadedBy: {
      type: mongoose.Schema.Types.Mixed,
      ref: 'User'
    },
    uploadedAt: Date
  },
  invoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
    default: null
  },
  invoiceStatus: {
    type: String,
    enum: ['not_generated', 'generated', 'sent'],
    default: 'not_generated'
  },
  deliveryChallanId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DeliveryChallan',
    default: null
  },
  deliveryChallanNumber: {
    type: String,
    default: null
  },
  status: {
    type: String,
    enum: Object.values(ORDER_STATUS),
    default: ORDER_STATUS.DRAFT
  },
  budgetCheck: {
    monthlyBudget: Number,
    usedBudget: Number,
    remainingBudget: Number,
    isWithinBudget: {
      type: Boolean,
      default: true
    }
  },
  approvals: [{
    level: {
      type: Number,
      required: true
    },
    approverId: {
      type: mongoose.Schema.Types.Mixed,  // Allow both ObjectId and string (for hardcoded admin)
      ref: 'User',
      required: false  // Not required - will be assigned when order reaches approval stage
    },
    approverRole: String,  // Store the role for reference
    status: {
      type: String,
      enum: Object.values(APPROVAL_STATUS),
      default: APPROVAL_STATUS.PENDING
    },
    comments: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    isRequired: {
      type: Boolean,
      default: true
    }
  }],
  // Vendor rejection tracking
  vendorRejections: [{
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    vendorName: String,
    reason: String,
    details: String,
    rejectedAt: { type: Date, default: Date.now }
  }],
  // Parent/child split order fields
  parentOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    default: null
  },
  childOrderIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  }],
  assignedVendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null
  },
  assignedVendorName: {
    type: String,
    default: null
  },
  // Vendor Routing Fields
  routingStatus: {
    type: String,
    enum: ['pending', 'assigned', 'split', 'failed'],
    default: 'pending'
  },
  routingAttempts: {
    type: Number,
    default: 0
  },
  routingLog: [{
    timestamp: {
      type: Date,
      default: Date.now
    },
    action: String,
    vendorId: mongoose.Schema.Types.ObjectId,
    vendorName: String,
    score: Number,
    reason: String,
    metadata: mongoose.Schema.Types.Mixed
  }],
  vendors: [{
    vendorId: mongoose.Schema.Types.ObjectId,
    vendorName: String,
    assignedItems: [mongoose.Schema.Types.ObjectId], // References to items._id
    status: {
      type: String,
      enum: ['assigned', 'confirmed', 'processing', 'shipped', 'delivered'],
      default: 'assigned'
    },
    expectedDelivery: Date,
    documents: [{
      type: {
        type: String,
        enum: ['invoice', 'challan', 'pod', 'grn']
      },
      fileName: String,
      filePath: String,
      uploadedAt: {
        type: Date,
        default: Date.now
      }
    }]
  }],
  timeline: [{
    status: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    updatedBy: {
      type: mongoose.Schema.Types.Mixed,  // Allow both ObjectId and string (for hardcoded admin)
      ref: 'User'
    },
    comments: String,
    metadata: mongoose.Schema.Types.Mixed
  }],
  budgetDeducted: {
    type: Boolean,
    default: false
  },
  deliveryRecipientName: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

// Validate adhocDetails is complete when orderType is adhoc (only on creation)
orderSchema.pre('validate', function(next) {
  if (this.orderType === 'adhoc' && this.isNew) {
    const d = this.adhocDetails;
    if (!d || !d.itemName || !d.itemDescription || !d.quantity || !d.unit || !d.justification || !d.urgency) {
      return next(new Error('adhocDetails is required and must be complete for adhoc orders'));
    }
  }
  next();
});

// Auto-generate order number with retry on duplicate
orderSchema.pre('save', async function(next) {
  if (!this.orderNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('Order').countDocuments();
      const candidate = `ORD-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('Order').exists({ orderNumber: candidate });
      if (!exists) { this.orderNumber = candidate; break; }
    }
    if (!this.orderNumber) {
      this.orderNumber = `ORD-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

// Add timeline entry on status change
orderSchema.pre('save', function(next) {
  if (this.isModified('status') && !this.isNew) {
    this.timeline.push({
      status: this.status,
      timestamp: new Date(),
      updatedBy: this._updatedBy || this.placedBy,
      comments: this._statusComment || `Status changed to ${this.status}`
    });
  }
  next();
});

// Compound indexes for performance
orderSchema.index({ customerId: 1, status: 1 });
orderSchema.index({ branchId: 1 });
orderSchema.index({ approvalStatus: 1 });
orderSchema.index({ requiresApproval: 1, approvalStatus: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ 'items.productId': 1 });

module.exports = mongoose.model('Order', orderSchema);