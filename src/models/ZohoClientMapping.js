const mongoose = require('mongoose');

// Maps a TradeNXT Customer (main_admin or branch) to a Zoho Books customer contact.
// Many TradeNXT branches → one Zoho contact is supported.
// One TradeNXT entity can have at most one active mapping per Zoho org.
const zohoClientMappingSchema = new mongoose.Schema({
  // TradeNXT side
  tradeNxtClientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
  },
  // null for main_admin customers; set for branch customers
  tradeNxtBranchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null,
  },

  // Zoho side
  organizationId: { type: String, required: true },
  zohoContactId: { type: String, required: true },
  zohoContactName: { type: String, default: '' },

  // Mapping metadata
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  notes: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
  updatedBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
}, { timestamps: true });

// One TradeNXT client/branch can have at most one active mapping per Zoho org
zohoClientMappingSchema.index(
  { tradeNxtClientId: 1, organizationId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
// Allow looking up all TradeNXT entities mapped to a given Zoho contact
zohoClientMappingSchema.index({ organizationId: 1, zohoContactId: 1 });
zohoClientMappingSchema.index({ tradeNxtClientId: 1 });

module.exports = mongoose.model('ZohoClientMapping', zohoClientMappingSchema);
