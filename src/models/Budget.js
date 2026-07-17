const mongoose = require('mongoose');

const budgetSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  budgetType: {
    type: String,
    enum: ['main', 'branch'],
    default: 'main'
  },
  parentBudgetId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Budget',
    default: null
  },
  allocatedAmount: {
    type: Number,
    required: true,
    min: 0
  },
  usedAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  availableAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  period: {
    type: String,
    enum: ['monthly', 'quarterly', 'yearly', 'custom'],
    default: 'monthly'
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  allocatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  metadata: {
    notes: String,
    restrictions: [String],
    autoRenew: {
      type: Boolean,
      default: false
    }
  }
}, {
  timestamps: true
});

// Calculate available amount before save
budgetSchema.pre('save', function(next) {
  this.availableAmount = this.allocatedAmount - this.usedAmount;
  next();
});

// Indexes for efficient queries
budgetSchema.index({ customerId: 1 });
budgetSchema.index({ branchId: 1 });
budgetSchema.index({ budgetType: 1 });
budgetSchema.index({ isActive: 1 });
budgetSchema.index({ startDate: 1, endDate: 1 });

module.exports = mongoose.model('Budget', budgetSchema);
