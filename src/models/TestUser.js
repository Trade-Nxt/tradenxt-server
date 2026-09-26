const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Completely separate collection for internal test users.
// These are NEVER queried by any existing code — safe to drop the collection to remove the feature.
const testUserSchema = new mongoose.Schema({
  firstName:  { type: String, required: true, trim: true },
  lastName:   { type: String, required: true, trim: true },
  email:      { type: String, required: true, lowercase: true, trim: true },
  phone:      { type: String, trim: true },
  password:   { type: String, required: true, minlength: 6 },
  role: {
    type: String,
    enum: ['central_admin', 'branch_admin'],
    required: true
  },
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
  isActive:   { type: Boolean, default: true },
  // Immutable marker — always 'test_user', never changes
  tag:        { type: String, default: 'test_user', immutable: true },
  lastLogin:  { type: Date, default: null }
}, { timestamps: true, collection: 'testusers' });

testUserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

testUserSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

// Unique email per customer (test users share email namespace only within testusers collection)
testUserSchema.index({ email: 1, customerId: 1 }, { unique: true });

module.exports = mongoose.model('TestUser', testUserSchema);
