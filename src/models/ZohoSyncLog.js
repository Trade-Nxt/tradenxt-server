const mongoose = require('mongoose');

const zohoSyncLogSchema = new mongoose.Schema({
  entityType: {
    type: String,
    enum: ['customer', 'vendor', 'client_invoice', 'vendor_bill'],
    required: true
  },
  entityId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  entityRef: {
    type: String,
    default: ''
  },
  zohoEntityType: {
    type: String,
    enum: ['contact', 'invoice', 'bill'],
    required: true
  },
  zohoId: {
    type: String,
    default: null
  },
  status: {
    type: String,
    enum: ['pending', 'synced', 'failed', 'skipped'],
    default: 'pending'
  },
  errorMessage: {
    type: String,
    default: null
  },
  attemptCount: {
    type: Number,
    default: 0
  },
  lastAttemptAt: {
    type: Date,
    default: null
  },
  syncedAt: {
    type: Date,
    default: null
  },
  runId: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

zohoSyncLogSchema.index({ entityType: 1, entityId: 1 });
zohoSyncLogSchema.index({ status: 1 });
zohoSyncLogSchema.index({ createdAt: -1 });
zohoSyncLogSchema.index({ runId: 1 });

module.exports = mongoose.model('ZohoSyncLog', zohoSyncLogSchema);
