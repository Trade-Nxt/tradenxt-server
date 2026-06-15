const mongoose = require('mongoose');

const tatRequestSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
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
  requestedTatDays: {
    type: Number,
    required: true,
    min: 1
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  reviewNote: {
    type: String,
    default: null
  },
  linkedCityTATId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CityTAT',
    default: null
  },
  updatedAt: {
    type: Date
  }
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

tatRequestSchema.index({ vendorId: 1, status: 1 });

module.exports = mongoose.models.TATRequest || mongoose.model('TATRequest', tatRequestSchema);
