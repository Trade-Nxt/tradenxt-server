const mongoose = require('mongoose');

const marketPriceSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  canonicalName: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  unit: { type: String, required: true, trim: true },
  currency: { type: String, default: 'INR' },
  source: {
    type: String,
    enum: ['manual', 'external_api', 'web_scrape', 'government', 'industry_report', 'market_report', 'industry_index', 'other'],
    default: 'manual'
  },
  sourceLabel: { type: String, trim: true },
  location: { type: mongoose.Schema.Types.Mixed },
  recordedAt: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },
  notes: String,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

marketPriceSchema.index({ productId: 1, recordedAt: -1 });
marketPriceSchema.index({ canonicalName: 'text' });
marketPriceSchema.index({ recordedAt: -1 });

module.exports = mongoose.model('MarketPrice', marketPriceSchema);
