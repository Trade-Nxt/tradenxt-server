const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  sku: {
    type: String,
    unique: true,
    uppercase: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  shortDescription: {
    type: String,
    trim: true,
    maxlength: 200
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true
  },
  brand: {
    type: String,
    trim: true
  },
  specifications: [{
    name: {
      type: String,
      required: true
    },
    value: {
      type: String,
      required: true
    },
    unit: String
  }],
  images: [{
    url: String,
    alt: String,
    size: Number,
    isPrimary: {
      type: Boolean,
      default: false
    },
    source: {
      type: String,
      enum: ['legacy', 'cloudfront'],
      default: 'legacy'
    },
    imagePrefix: String
  }],
  pricing: {
    basePrice: {
      type: Number,
      required: true,
      min: 0
    },
    mrp: {
      type: Number,
      min: 0
    },
    gstRate: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },
    hsnCode: {
      type: String,
      required: true
    }
  },
  inventory: {
    unit: {
      type: String,
      enum: [
        'mg', 'gram', 'kg', 'quintal', 'ton',
        'ml', 'cl', 'liter', 'gallon', 'barrel', 'cubic_meter',
        'mm', 'cm', 'meter', 'foot', 'yard', 'inch', 'sqft', 'sqmeter',
        'piece', 'dozen', 'gross', 'pair', 'set', 'kit',
        'box', 'carton', 'bundle', 'roll', 'bag', 'sack',
        'tin', 'can', 'bottle', 'drum', 'pallet', 'strip', 'pack',
        'kwh', 'unit'
      ],
      required: true
    },
    packSize:  { type: Number, default: 1,  min: 0.001 },
    packLabel: { type: String, default: '', maxlength: 50 },
    packUom:   { type: String, default: '' },
    minOrderQty: {
      type: Number,
      default: 1,
      min: 1
    },
    maxOrderQty: {
      type: Number,
      min: 1
    },
    inStock: {
      type: Boolean,
      default: true
    },
    stockStatus: {
      type: String,
      enum: ['in_stock', 'low_stock', 'out_of_stock'],
      default: 'in_stock'
    }
  },
  tags: [String],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Auto-generate SKU if not provided
productSchema.pre('save', async function(next) {
  if (!this.sku) {
    const last = await mongoose.model('Product')
      .findOne({ sku: /^PRD\d+$/ })
      .sort({ sku: -1 })
      .select('sku')
      .lean();
    const lastNum = last ? parseInt(last.sku.replace('PRD', ''), 10) : 0;
    this.sku = `PRD${String(lastNum + 1).padStart(8, '0')}`;
  }
  next();
});

// Ensure only one primary image
productSchema.pre('save', function(next) {
  const primaryImages = this.images.filter(img => img.isPrimary);
  if (primaryImages.length > 1) {
    this.images.forEach((img, index) => {
      if (index > 0) img.isPrimary = false;
    });
  }
  next();
});

// Text index for search
productSchema.index({ name: 'text', description: 'text', brand: 'text' });

module.exports = mongoose.model('Product', productSchema);