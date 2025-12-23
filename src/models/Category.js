const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  categoryId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    match: /^[A-Z]{2}-\d{4}$/
  },
  level1MainCategory: {
    type: String,
    required: true,
    trim: true
  },
  level2SubCategory: {
    type: String,
    required: true,
    trim: true
  },
  level3ProductType: {
    type: String,
    required: true,
    trim: true
  },
  hsnCode: {
    type: String,
    required: true,
    match: /^\d{8}$/
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
categorySchema.index({ level1MainCategory: 1 });
categorySchema.index({ level2SubCategory: 1 });
categorySchema.index({ level3ProductType: 1 });
categorySchema.index({ hsnCode: 1 });
categorySchema.index({ level1MainCategory: 1, level2SubCategory: 1 });
categorySchema.index({ level1MainCategory: 1, level2SubCategory: 1, level3ProductType: 1 });

// Virtual for full category path
categorySchema.virtual('fullPath').get(function() {
  return `${this.level1MainCategory} > ${this.level2SubCategory} > ${this.level3ProductType}`;
});

categorySchema.set('toJSON', { virtuals: true });
categorySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Category', categorySchema);