const mongoose = require('mongoose');

const challanBrandingProfileSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
    unique: true
  },
  useCustomBranding: { type: Boolean, default: false },
  companyName:    { type: String, default: '' },
  companyAddress: { type: String, default: '' },
  gstin:          { type: String, default: '' },
  phone:          { type: String, default: '' },
  email:          { type: String, default: '' },
  website:        { type: String, default: '' },
  logoUrl:        { type: String, default: '' },
  termsText:      { type: String, default: null },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.model('ChallanBrandingProfile', challanBrandingProfileSchema);
