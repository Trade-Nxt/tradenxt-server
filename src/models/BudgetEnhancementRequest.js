const mongoose = require('mongoose');

const budgetEnhancementRequestSchema = new mongoose.Schema({
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  requestedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  currentBudget: {
    type: Number,
    required: true,
    min: 0
  },
  requestedAmount: {
    type: Number,
    required: true,
    min: 0
  },
  justification: {
    type: String,
    required: true,
    maxlength: 1000
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  reviewedAt: {
    type: Date,
    default: null
  },
  reviewComments: {
    type: String,
    maxlength: 500
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  requestType: {
    type: String,
    enum: ['increase', 'emergency', 'seasonal'],
    default: 'increase'
  },
  metadata: {
    originalRequestedAmount: Number,
    approvedAmount: Number,
    effectiveDate: Date,
    expiryDate: Date
  }
}, {
  timestamps: true
});

// Indexes for efficient queries
budgetEnhancementRequestSchema.index({ branchId: 1 });
budgetEnhancementRequestSchema.index({ customerId: 1 });
budgetEnhancementRequestSchema.index({ requestedBy: 1 });
budgetEnhancementRequestSchema.index({ status: 1 });
budgetEnhancementRequestSchema.index({ createdAt: -1 });

module.exports = mongoose.model('BudgetEnhancementRequest', budgetEnhancementRequestSchema);