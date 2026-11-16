const mongoose = require('mongoose');

// Maps a TradeNXT Product to a Zoho Books Item.
// One-to-one per organization: one TradeNXT product → one Zoho item per org.
// One Zoho item should not be assigned to multiple TradeNXT products (enforced by index).
const zohoProductMappingSchema = new mongoose.Schema({
  // TradeNXT side
  tradeNxtProductId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },

  // Zoho side — references imported ZohoItem record
  zohoItemId: { type: String, required: true },
  zohoItemName: { type: String, default: '' },
  zohoItemSku: { type: String, default: '' },

  // Organization isolation
  organizationId: { type: String, required: true },

  // Mapping state
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  notes: { type: String, default: '' },

  // Audit
  createdBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
  updatedBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
}, { timestamps: true });

// One TradeNXT product can have at most one active mapping per Zoho org
zohoProductMappingSchema.index(
  { tradeNxtProductId: 1, organizationId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
// One Zoho item should not be mapped to multiple TradeNXT products per org
zohoProductMappingSchema.index(
  { zohoItemId: 1, organizationId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
zohoProductMappingSchema.index({ organizationId: 1 });
zohoProductMappingSchema.index({ tradeNxtProductId: 1 });

module.exports = mongoose.model('ZohoProductMapping', zohoProductMappingSchema);
