const mongoose = require('mongoose');

// Imported Zoho Books items (products/services).
// Used as the source for item resolution during invoice sync.
const zohoItemSchema = new mongoose.Schema({
  organizationId: { type: String, required: true, index: true },
  zohoItemId: { type: String, required: true },

  itemName: { type: String, default: '' },
  sku: { type: String, default: '' },
  description: { type: String, default: '' },
  // sales | purchases | sales_and_purchases | inventory
  itemType: { type: String, default: '' },
  // goods | service
  productType: { type: String, default: '' },
  hsnOrSac: { type: String, default: '' },
  unit: { type: String, default: '' },

  // Rates — stored as strings to avoid float precision issues; parse when needed
  salesRate: { type: String, default: null },
  purchaseRate: { type: String, default: null },
  salesDescription: { type: String, default: '' },
  purchaseDescription: { type: String, default: '' },

  // Accounts
  salesAccountId: { type: String, default: '' },
  salesAccountName: { type: String, default: '' },
  purchaseAccountId: { type: String, default: '' },
  purchaseAccountName: { type: String, default: '' },
  inventoryAccountId: { type: String, default: '' },
  inventoryAccountName: { type: String, default: '' },

  // Tax
  taxId: { type: String, default: '' },
  taxName: { type: String, default: '' },
  taxPercentage: { type: Number, default: null },
  taxType: { type: String, default: '' },
  exemptionReason: { type: String, default: '' },

  // Inventory
  reorderLevel: { type: Number, default: null },
  openingStock: { type: Number, default: null },
  initialStockRate: { type: String, default: null },

  // Status
  status: { type: String, default: 'active' }, // active | inactive
  isActive: { type: Boolean, default: true },

  // Zoho timestamps
  zohoCreatedTime: { type: Date, default: null },
  zohoLastModifiedTime: { type: Date, default: null },

  customFields: { type: mongoose.Schema.Types.Mixed, default: [] },
  lastSyncedAt: { type: Date, default: null },
}, { timestamps: true });

zohoItemSchema.index({ organizationId: 1, zohoItemId: 1 }, { unique: true });
zohoItemSchema.index({ organizationId: 1, itemType: 1 });
zohoItemSchema.index({ itemName: 'text', sku: 'text' });

module.exports = mongoose.model('ZohoItem', zohoItemSchema);
