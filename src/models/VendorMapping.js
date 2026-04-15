const mongoose = require('mongoose');

const vendorMappingSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  
  // Category Mappings
  categories: [{
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    priority: {
      type: Number,
      default: 5,
      min: 1,
      max: 10
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  
  // Location Mappings
  serviceableLocations: {
    pincodes: [String],
    cities: [String],
    states: [String],
    allIndia: {
      type: Boolean,
      default: false
    }
  },
  
  // Capacity Settings
  capacity: {
    maxOrdersPerDay: {
      type: Number,
      default: 50
    },
    maxOrderValuePerDay: {
      type: Number,
      default: 1000000 // 10 lakhs
    },
    currentOrdersToday: {
      type: Number,
      default: 0
    },
    currentValueToday: {
      type: Number,
      default: 0
    },
    lastResetDate: {
      type: Date,
      default: Date.now
    }
  },
  
  // Pricing Tier
  pricingTier: {
    type: String,
    enum: ['competitive', 'standard', 'premium'],
    default: 'standard'
  },
  
  // Minimum Order Value
  minimumOrderValue: {
    type: Number,
    default: 0
  },
  
  // Lead Time Override (if different from vendor default)
  leadTimeDays: {
    type: Number,
    min: 1
  },
  
  // Active Status
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Notes
  notes: String
}, {
  timestamps: true
});

// Compound indexes
vendorMappingSchema.index({ vendorId: 1, isActive: 1 });
vendorMappingSchema.index({ 'categories.categoryId': 1 });
vendorMappingSchema.index({ 'serviceableLocations.cities': 1 });
vendorMappingSchema.index({ 'serviceableLocations.states': 1 });
vendorMappingSchema.index({ 'serviceableLocations.pincodes': 1 });

// Method to check if vendor can service a location
vendorMappingSchema.methods.canServiceLocation = function(city, state, pincode) {
  if (!this.isActive) return false;
  
  // Check if all India service
  if (this.serviceableLocations.allIndia) return true;
  
  // If no location filters provided, treat as match
  if (!city && !state && !pincode) return true;
  
  // Check pincode
  if (pincode && this.serviceableLocations.pincodes.includes(pincode)) return true;
  
  // Check city (case-insensitive)
  if (city && this.serviceableLocations.cities.some(c => c.toLowerCase() === city.toLowerCase())) return true;
  
  // Check state (case-insensitive)
  if (state && this.serviceableLocations.states.some(s => s.toLowerCase() === state.toLowerCase())) return true;
  
  return false;
};

// Method to check if vendor has capacity
vendorMappingSchema.methods.hasCapacity = function(orderValue = 0) {
  // Reset if new day
  const today = new Date().setHours(0, 0, 0, 0);
  const lastReset = new Date(this.capacity.lastResetDate).setHours(0, 0, 0, 0);
  
  if (today > lastReset) {
    this.capacity.currentOrdersToday = 0;
    this.capacity.currentValueToday = 0;
    this.capacity.lastResetDate = new Date();
  }
  
  // Check order count
  if (this.capacity.currentOrdersToday >= this.capacity.maxOrdersPerDay) {
    return false;
  }
  
  // Check order value
  if (this.capacity.currentValueToday + orderValue > this.capacity.maxOrderValuePerDay) {
    return false;
  }
  
  return true;
};

// Method to reserve capacity
vendorMappingSchema.methods.reserveCapacity = function(orderValue = 0) {
  this.capacity.currentOrdersToday += 1;
  this.capacity.currentValueToday += orderValue;
  return this.save();
};

module.exports = mongoose.model('VendorMapping', vendorMappingSchema);
