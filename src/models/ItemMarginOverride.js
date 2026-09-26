const mongoose = require('mongoose');

const itemMarginOverrideSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  overrideMargin: {
    type: Number,
    required: true,
    min: -100,
    max: 100
  },
  skipMrpCap: {
    type: Boolean,
    default: false
  },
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

itemMarginOverrideSchema.index({ productId: 1 }, { unique: true });

module.exports = mongoose.model('ItemMarginOverride', itemMarginOverrideSchema);
