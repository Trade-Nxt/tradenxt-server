const mongoose = require('mongoose');

const walletTransactionSchema = new mongoose.Schema({
  transactionNumber: {
    type: String,
    unique: true,
    sparse: true
  },
  walletId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'EscrowWallet',
    required: true
  },
  // Transaction type
  type: {
    type: String,
    enum: ['credit', 'debit', 'hold', 'release', 'withdrawal'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  // Running balance after this transaction
  balanceAfter: {
    type: Number,
    default: 0
  },
  // Reference
  description: {
    type: String,
    required: true,
    trim: true
  },
  referenceType: {
    type: String,
    enum: ['add_funds', 'order_payment', 'invoice_payment', 'vendor_settlement', 'withdrawal', 'refund', 'platform_fee', 'margin_credit', 'manual'],
    default: 'manual'
  },
  referenceId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  // Approval (for client/vendor fund additions)
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'auto_approved'],
    default: 'auto_approved'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  approvedAt: {
    type: Date,
    default: null
  },
  rejectionReason: {
    type: String,
    default: null
  },
  // Payment reference (UTR, transaction ID, etc.)
  paymentReference: {
    type: String,
    trim: true,
    default: null
  },
  paymentMode: {
    type: String,
    enum: ['bank_transfer', 'upi', 'neft', 'rtgs', 'cheque', 'internal', 'other'],
    default: 'bank_transfer'
  },
  // Withdrawal-specific
  withdrawalBankAccountId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  // Who initiated
  initiatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true
});

walletTransactionSchema.index({ walletId: 1, createdAt: -1 });
walletTransactionSchema.index({ approvalStatus: 1 });
walletTransactionSchema.index({ type: 1 });

// Auto-generate transaction number with retry on duplicate
walletTransactionSchema.pre('save', async function(next) {
  if (!this.transactionNumber) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await mongoose.model('WalletTransaction').countDocuments();
      const candidate = `TXN-${year}-TNXT-${String(count + 1 + attempt).padStart(8, '0')}`;
      const exists = await mongoose.model('WalletTransaction').exists({ transactionNumber: candidate });
      if (!exists) { this.transactionNumber = candidate; break; }
    }
    if (!this.transactionNumber) {
      this.transactionNumber = `TXN-${year}-TNXT-${Date.now()}`;
    }
  }
  next();
});

module.exports = mongoose.model('WalletTransaction', walletTransactionSchema);
