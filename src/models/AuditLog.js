const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  // Client scoping — always required
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
    index: true
  },
  // Branch scoping — null means client-level action
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null,
    index: true
  },

  // Actor — who performed the action (snapshot at time of action)
  actorId: {
    type: String, // String to support hardcoded 'admin' id
    default: null
  },
  actorName: { type: String, default: 'System' },
  actorRole: {
    type: String,
    enum: ['super_admin', 'central_admin', 'branch_admin', 'vendor', 'system'],
    default: 'system'
  },
  actorEmail: { type: String, default: null },

  // Action classification
  category: {
    type: String,
    enum: ['auth', 'user', 'customer', 'branch', 'order', 'invoice', 'payment', 'rate_card', 'budget', 'transaction', 'approval', 'vendor'],
    required: true,
    index: true
  },
  action: {
    type: String,
    required: true,
    index: true
  },

  // Human-readable summary
  description: { type: String, required: true },

  // Entity reference
  entityType: {
    type: String,
    enum: ['order', 'invoice', 'payment', 'user', 'customer', 'branch', 'rate_card', 'budget', 'transaction', 'wallet', 'vendor_order', null],
    default: null
  },
  entityId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  entityRef: { type: String, default: null }, // human-readable ref e.g. order number

  // Extra context / diff
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },

  // For auth events
  ipAddress: { type: String, default: null },

  // Outcome
  status: {
    type: String,
    enum: ['success', 'failed'],
    default: 'success'
  },
  errorMessage: { type: String, default: null }
}, {
  timestamps: true
});

// Compound indexes for common query patterns
auditLogSchema.index({ customerId: 1, createdAt: -1 });
auditLogSchema.index({ customerId: 1, branchId: 1, createdAt: -1 });
auditLogSchema.index({ customerId: 1, category: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
