const mongoose = require('mongoose');

const invoiceSettingSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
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

// One setting per customer (HQ or branch)
invoiceSettingSchema.index({ customerId: 1 }, { unique: true });

module.exports = mongoose.model('InvoiceSetting', invoiceSettingSchema);
