const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { USER_ROLES } = require('../config/constants');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  lastName: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  role: {
    type: String,
    enum: Object.values(USER_ROLES),
    required: true
  },
  // Vendor reference for vendor users
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null
  },
  // User type for role differentiation
  userType: {
    type: String,
    enum: ['central_admin', 'branch_admin', 'vendor'],
    default: 'central_admin'
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: false
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  branchIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  }],
  canApproveOrders: {
    type: Boolean,
    default: false
  },
  canCreateBranches: {
    type: Boolean,
    default: false
  },
  locationAccess: [{
    locationId: mongoose.Schema.Types.ObjectId,
    permissions: [String]
  }],
  approvalLimits: {
    maxOrderValue: Number,
    requiresSecondaryApproval: Boolean
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: Date,
  loginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date
}, {
  timestamps: true
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function(password) {
  return bcrypt.compare(password, this.password);
};

userSchema.methods.isLocked = function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
};

// Indexes for efficient queries
userSchema.index({ customerId: 1 });
userSchema.index({ branchId: 1 });
userSchema.index({ userType: 1 });
// Email index is already defined as unique in schema, no need to add here

module.exports = mongoose.model('User', userSchema);