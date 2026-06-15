const mongoose = require('mongoose');

const cityTATSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null
  },
  originCity: {
    type: String,
    required: true,
    trim: true
  },
  destinationCity: {
    type: String,
    required: true,
    trim: true
  },
  tatDays: {
    type: Number,
    required: true,
    min: 1
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  source: {
    type: String,
    enum: ['admin', 'vendor_request'],
    required: true
  },
  updatedAt: {
    type: Date
  }
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

cityTATSchema.index({ vendorId: 1, originCity: 1, destinationCity: 1 });

module.exports = mongoose.models.CityTAT || mongoose.model('CityTAT', cityTATSchema);
