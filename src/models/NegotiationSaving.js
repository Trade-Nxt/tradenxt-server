const mongoose = require('mongoose');

const negotiationSavingSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  initialQuote: { type: Number, required: true, min: 0 },
  finalPrice: { type: Number, required: true, min: 0 },
  quantity: { type: Number, default: 1, min: 1 },
  unit: { type: String, trim: true },
  currency: { type: String, default: 'INR' },
  // Auto-calculated
  savingPerUnit: { type: Number },
  savingPercent: { type: Number },
  totalSaving: { type: Number },
  // Market context at time of negotiation
  marketPriceAtTime: { type: Number },
  marketDeviationAtTime: { type: Number },
  aiRecommendationUsed: { type: Boolean, default: false },
  aiSuggestedTarget: { type: Number },
  notes: String,
  negotiatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

negotiationSavingSchema.pre('save', function (next) {
  this.savingPerUnit = this.initialQuote - this.finalPrice;
  this.savingPercent = this.initialQuote > 0
    ? Math.round(((this.initialQuote - this.finalPrice) / this.initialQuote) * 10000) / 100
    : 0;
  this.totalSaving = this.savingPerUnit * (this.quantity || 1);
  next();
});

negotiationSavingSchema.index({ productId: 1, negotiatedAt: -1 });
negotiationSavingSchema.index({ customerId: 1, negotiatedAt: -1 });
negotiationSavingSchema.index({ vendorId: 1, negotiatedAt: -1 });
negotiationSavingSchema.index({ negotiatedAt: -1 });

module.exports = mongoose.model('NegotiationSaving', negotiationSavingSchema);
