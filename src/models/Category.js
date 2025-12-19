const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  code: {
    type: String,
    unique: true,
    uppercase: true
  },

  description: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Auto-generate code
categorySchema.pre('save', async function(next) {
  if (!this.code) {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.code = `CAT${timestamp}${random}`;
  }
  next();
});

// Indexes defined in schema fields

module.exports = mongoose.model('Category', categorySchema);