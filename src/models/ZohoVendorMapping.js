const mongoose = require('mongoose');

// Maps a TradeNXT Vendor to a Zoho Books vendor contact.
// Many TradeNXT vendors → one Zoho contact is supported.
const zohoVendorMappingSchema = new mongoose.Schema({
  tradeNxtVendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true,
  },
  organizationId: { type: String, required: true },
  zohoContactId: { type: String, required: true },
  zohoContactName: { type: String, default: '' },

  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  notes: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
  updatedBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
}, { timestamps: true });

zohoVendorMappingSchema.index(
  { tradeNxtVendorId: 1, organizationId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
zohoVendorMappingSchema.index({ organizationId: 1, zohoContactId: 1 });
zohoVendorMappingSchema.index({ tradeNxtVendorId: 1 });

module.exports = mongoose.model('ZohoVendorMapping', zohoVendorMappingSchema);
