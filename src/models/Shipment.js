const mongoose = require('mongoose');

const shipmentSchema = new mongoose.Schema({
  // References
  vendorOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VendorOrder',
    required: true
  },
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

  // Shipment Number (auto-generated)
  shipmentNumber: {
    type: String,
    unique: true
  },

  // Tracking Information
  trackingNumber: String,
  courierPartner: String,
  courierName: String,

  // Dates
  dispatchDate: Date,
  expectedDeliveryDate: Date,
  actualDeliveryDate: Date,

  // Status
  status: {
    type: String,
    enum: ['dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned'],
    default: 'dispatched'
  },

  // Current Location
  currentLocation: {
    city: String,
    state: String,
    country: String,
    latitude: Number,
    longitude: Number,
    lastUpdated: Date
  },

  // Tracking History
  trackingHistory: [{
    status: String,
    location: {
      city: String,
      state: String,
      country: String,
      latitude: Number,
      longitude: Number
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    notes: String
  }],

  // Vehicle Details
  vehicleDetails: {
    vehicleNumber: String,
    driverName: String,
    driverPhone: String,
    vehicleType: String
  },

  // Package Details
  packageDetails: {
    weight: Number,
    weightUnit: {
      type: String,
      enum: ['kg', 'lbs'],
      default: 'kg'
    },
    dimensions: {
      length: Number,
      width: Number,
      height: Number,
      unit: {
        type: String,
        enum: ['cm', 'inches'],
        default: 'cm'
      }
    },
    numberOfPackages: Number,
    description: String
  },

  // Special Instructions
  specialInstructions: String,
  deliveryNotes: String,

  // Proof of Delivery (POD)
  proofOfDelivery: {
    receiverName: String,
    receiverSignature: String, // File path
    receiverId: String,
    deliveryPhoto: String, // File path
    gpsLocation: {
      latitude: Number,
      longitude: Number,
      accuracy: Number
    },
    deliveryOTP: String,
    deliveryTime: Date,
    notes: String
  },

  // Delivery Challan Reference
  deliveryChallanId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DeliveryChallan'
  },

  // E-way Bill (if applicable)
  ewayBillNumber: String,
  ewayBillValidTill: Date,

  // Delivery Address
  deliveryAddress: {
    branchName: String,
    addressLine1: String,
    addressLine2: String,
    city: String,
    state: String,
    pincode: String,
    contactPerson: String,
    contactPhone: String
  },

  // Flags
  isActive: {
    type: Boolean,
    default: true
  },
  isDelayed: {
    type: Boolean,
    default: false
  },
  delayReason: String,
  requiresSignature: {
    type: Boolean,
    default: true
  },
  isFragile: {
    type: Boolean,
    default: false
  },
  requiresRefrigeration: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

// Auto-generate shipment number with retry on duplicate
shipmentSchema.pre('save', async function(next) {
  if (!this.shipmentNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('Shipment').countDocuments();
      const candidate = `SHP-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('Shipment').exists({ shipmentNumber: candidate });
      if (!exists) { this.shipmentNumber = candidate; break; }
    }
    if (!this.shipmentNumber) {
      this.shipmentNumber = `SHP-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

// Indexes for performance
shipmentSchema.index({ vendorOrderId: 1 });
shipmentSchema.index({ orderId: 1 });
shipmentSchema.index({ vendorId: 1 });
shipmentSchema.index({ shipmentNumber: 1 });
shipmentSchema.index({ trackingNumber: 1 });
shipmentSchema.index({ status: 1 });
shipmentSchema.index({ dispatchDate: 1 });
shipmentSchema.index({ expectedDeliveryDate: 1 });

module.exports = mongoose.model('Shipment', shipmentSchema);
