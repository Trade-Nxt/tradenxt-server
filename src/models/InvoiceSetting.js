const mongoose = require('mongoose');

const invoiceSettingSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true
  },
  paymentTerms: {
    type: String,
    enum: ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60'],
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// One setting per client-vendor pair
invoiceSettingSchema.index({ customerId: 1, vendorId: 1 }, { unique: true });

module.exports = mongoose.model('InvoiceSetting', invoiceSettingSchema);
