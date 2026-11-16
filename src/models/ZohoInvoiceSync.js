const mongoose = require('mongoose');

// Tracks every attempt to synchronize a TradeNXT invoice/bill to Zoho Books.
// Financial safety: one record per (tradeNxtInvoiceId, organizationId, documentType).
// Statuses: not_synced | ready | syncing | synced | failed | unknown | duplicate
const zohoInvoiceSyncSchema = new mongoose.Schema({
  // TradeNXT document
  tradeNxtInvoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
    required: true,
  },
  tradeNxtInvoiceNumber: { type: String, default: '' },
  // customer_invoice | vendor_bill
  documentType: {
    type: String,
    enum: ['customer_invoice', 'vendor_bill'],
    required: true,
  },

  // Zoho org
  organizationId: { type: String, required: true },

  // Zoho document (populated after successful sync)
  zohoDocumentId: { type: String, default: null },
  zohoDocumentNumber: { type: String, default: null },

  // Sync state machine
  syncStatus: {
    type: String,
    enum: ['not_synced', 'ready', 'syncing', 'synced', 'failed', 'unknown', 'duplicate'],
    default: 'not_synced',
  },

  // Audit
  attemptCount: { type: Number, default: 0 },
  lastAttemptAt: { type: Date, default: null },
  syncedAt: { type: Date, default: null },
  initiatedBy: { type: mongoose.Schema.Types.Mixed, ref: 'User', default: null },
  lastError: { type: String, default: null },
  lastErrorCode: { type: String, default: null },

  // Reconciliation: if a request timed out, we store the reference used to search Zoho
  reconciliationRef: { type: String, default: null },
  reconciledAt: { type: Date, default: null },

  // Snapshot of what was sent (sanitized — no tokens)
  requestSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
  responseSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },

  // Zoho contact used
  zohoContactId: { type: String, default: null },
}, { timestamps: true });

// One sync record per invoice per org per document type
zohoInvoiceSyncSchema.index(
  { tradeNxtInvoiceId: 1, organizationId: 1, documentType: 1 },
  { unique: true }
);
zohoInvoiceSyncSchema.index({ syncStatus: 1 });
zohoInvoiceSyncSchema.index({ organizationId: 1, documentType: 1 });
zohoInvoiceSyncSchema.index({ zohoDocumentId: 1 });

module.exports = mongoose.model('ZohoInvoiceSync', zohoInvoiceSyncSchema);
