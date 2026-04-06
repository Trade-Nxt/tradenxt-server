const mongoose = require('mongoose');

const savedAddressSchema = new mongoose.Schema({
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
    index: true
  },
  label: {
    type: String,
    trim: true,
    default: ''
  },
  addressLine1: { type: String, required: true, trim: true },
  addressLine2: { type: String, trim: true, default: '' },
  city:         { type: String, required: true, trim: true },
  state:        { type: String, required: true, trim: true },
  pincode: {
    type: String,
    required: true,
    match: [/^[1-9][0-9]{5}$/, 'Invalid pincode']
  },
  country:  { type: String, default: 'India' },
  usageCount: { type: Number, default: 1 },
  lastUsedAt: { type: Date, default: Date.now },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

// Compound index for fast duplicate lookup
savedAddressSchema.index({ branchId: 1, addressLine1: 1, pincode: 1 });

module.exports = mongoose.model('SavedAddress', savedAddressSchema);
