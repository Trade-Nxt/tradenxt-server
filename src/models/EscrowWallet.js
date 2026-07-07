const mongoose = require('mongoose');

const bankAccountSchema = new mongoose.Schema({
  accountName: { type: String, required: true, trim: true },
  accountNumber: { type: String, required: true, trim: true },
  ifscCode: { type: String, required: true, trim: true, uppercase: true },
  bankName: { type: String, required: true, trim: true },
  branch: { type: String, required: true, trim: true },
  accountType: { type: String, enum: ['savings', 'current'], default: 'current' },
  isPrimary: { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false }
}, { _id: true });

const escrowWalletSchema = new mongoose.Schema({
  // Owner
  ownerType: {
    type: String,
    enum: ['client', 'vendor', 'platform'],
    required: true
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'ownerRef',
    default: null
  },
  ownerRef: {
    type: String,
    enum: ['Customer', 'Vendor'],
    default: null
  },
  ownerName: {
    type: String,
    trim: true
  },

  // Balance
  balance: {
    type: Number,
    default: 0,
    min: 0
  },
  holdAmount: {
    type: Number,
    default: 0,
    min: 0
  },

  // Bank accounts
  bankAccounts: [bankAccountSchema],

  // Status
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

escrowWalletSchema.index({ ownerType: 1, ownerId: 1 }, { unique: true, sparse: true });
escrowWalletSchema.index({ ownerType: 1 });

module.exports = mongoose.model('EscrowWallet', escrowWalletSchema);
