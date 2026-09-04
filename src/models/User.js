const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { USER_ROLES } = require('../config/constants');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: false,
    lowercase: true,
    trim: true
  },
  // Vendor-specific username login
  username: {
    type: String,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true
  },
  // Only set for BYV vendors — links vendor login to a specific client
  vendorClientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null
  },
  password: {
    type: String,
    required: false,
    minlength: 6
  },
  // Password management
  passwordSetAt: {
    type: Date,
    default: null
  },
  passwordSetBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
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
    enum: ['super_admin', 'central_admin', 'branch_admin', 'vendor'],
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
  mustChangePassword: {
    type: Boolean,
    default: false
  },
  cognitoSub: {
    type: String,
    default: null
  },
  cognitoMigrated: {
    type: Boolean,
    default: false
  },
  cognitoPasswordSynced: {
    type: Boolean,
    default: false
  },
  profileImage: {
    type: String,
    default: null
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
  if (!this.password) return next(); // skip hashing if no password set yet
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function(password) {
  if (!this.password) return false;
  return bcrypt.compare(password, this.password);
};

userSchema.methods.isLocked = function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
};

// Indexes for efficient queries
userSchema.index({ customerId: 1 });
userSchema.index({ branchId: 1 });
userSchema.index({ userType: 1 });
userSchema.index({ vendorClientId: 1 });
// TradeNXT vendors (vendorClientId: null): email must be globally unique among them
// BYV vendors (vendorClientId set): same email allowed under different clients
userSchema.index({ email: 1, vendorClientId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('User', userSchema);