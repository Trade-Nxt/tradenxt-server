const mongoose = require('mongoose');

const clientMarginProfileSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  marginAdjustment: {
    type: Number,
    required: true,
    min: -50,
    max: 0
  },
  categories: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  }],
  reason: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  setBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

clientMarginProfileSchema.index({ customerId: 1 }, { unique: true });

module.exports = mongoose.model('ClientMarginProfile', clientMarginProfileSchema);
