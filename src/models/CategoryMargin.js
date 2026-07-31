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
    min: -100,
    max: 100
  },
  marginMax: {
    type: Number,
    required: true,
    min: -100,
    max: 100
  },
  marginDefault: {
    type: Number,
    required: true,
    min: -100,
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

module.exports = mongoose.model('CategoryMargin', categoryMarginSchema);
