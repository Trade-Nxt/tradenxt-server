const mongoose = require('mongoose');

const categoryMarginSchema = new mongoose.Schema({
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true
  },
  categoryName: {
    type: String,
    required: true,
    trim: true
  },
  marginMin: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  marginMax: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  marginDefault: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  floorMin: {
    type: Number,
    default: 3,
    min: 0,
    max: 100
  },
  isActive: {
    type: Boolean,
    default: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

categoryMarginSchema.index({ categoryId: 1 }, { unique: true });

// Validate marginDefault is within band
categoryMarginSchema.pre('validate', function (next) {
  if (this.marginMin > this.marginMax) {
    return next(new Error('marginMin cannot exceed marginMax'));
  }
  if (this.marginDefault < this.marginMin || this.marginDefault > this.marginMax) {
    return next(new Error('marginDefault must be within marginMin and marginMax band'));
  }
  next();
});

module.exports = mongoose.model('CategoryMargin', categoryMarginSchema);
