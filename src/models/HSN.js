const mongoose = require('mongoose');

const hsnSchema = new mongoose.Schema({
  hsnCode: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    match: /^\d{4}(\d{2}(\d{2})?)?$/
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  gstRate: {
    type: Number,
    required: true,
    enum: [0, 5, 12, 18, 28]
  },
  category: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

hsnSchema.index({ hsnCode: 1 }, { unique: true });
hsnSchema.index({ description: 'text' });

module.exports = mongoose.model('HSN', hsnSchema);
