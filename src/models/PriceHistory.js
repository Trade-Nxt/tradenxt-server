const mongoose = require('mongoose');

// Running log of all vendor-quoted/purchased prices per product
const priceHistorySchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
  price: { type: Number, required: true, min: 0 },
  unit: { type: String, trim: true },
  currency: { type: String, default: 'INR' },
  quantity: { type: Number, min: 0 },
  sourceType: {
    type: String,
    enum: ['vendor_rate_card', 'vendor_pricing', 'vendor_order', 'market_price', 'manual'],
    required: true
  },
  sourceId: { type: mongoose.Schema.Types.ObjectId },
  location: { city: String, state: String },
  recordedAt: { type: Date, default: Date.now }
}, { timestamps: true });

priceHistorySchema.index({ productId: 1, recordedAt: -1 });
priceHistorySchema.index({ productId: 1, vendorId: 1, recordedAt: -1 });
priceHistorySchema.index({ sourceType: 1, sourceId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('PriceHistory', priceHistorySchema);
