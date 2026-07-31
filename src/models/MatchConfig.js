const mongoose = require('mongoose');

const doaThresholdSchema = new mongoose.Schema({
  limit:        { type: Number, default: null }, // null = no upper bound (catch-all)
  approverRole: { type: String, required: true }
}, { _id: false });

const matchConfigSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },

  // OCR confidence below this → route to human review before matching
  ocrConfidenceThreshold: {
    type: Number,
    default: 0.85,
    min: 0,
    max: 1
  },

  // When true, contract/catalog locked price is used as the price reference (4-way match)
  useContractPriceLeg: {
    type: Boolean,
    default: false
  },

  tolerances: {
    // Price variance: resolve on LOWER of pct vs abs to stop high-value items slipping through
    pricePct: { type: Number, default: 0.02, min: 0 }, // 2%
    priceAbs: { type: Number, default: 250,  min: 0 }, // INR per unit cap

    // Quantity tolerance (useful for weight-based consumables)
    qtyPct:   { type: Number, default: 0.05, min: 0 }, // 5%

    // Minor total/arithmetic variance auto-pass
    valueAbs: { type: Number, default: 500,  min: 0 }, // INR

    // Freight / handling band
    chargePct: { type: Number, default: 0.10, min: 0 } // 10%
  },

  // Invoices below this total value auto-pass without human review
  autoPassBelowValue: {
    type: Number,
    default: 500,
    min: 0
  },

  // Delegation of Authority — determines which approver role handles exceptions by invoice value
  doaThresholds: {
    type: [doaThresholdSchema],
    default: [
      { limit: 50000,  approverRole: 'central_admin' },
      { limit: 500000, approverRole: 'central_admin' },
      { limit: null,   approverRole: 'super_admin'   }
    ]
  },

  // Where to deliver alerts
  alertChannels: {
    type: [String],
    enum: ['dashboard', 'email', 'slack'],
    default: ['dashboard', 'email']
  },

  // How each severity level is handled
  severityRouting: {
    CRITICAL: {
      type: String,
      enum: ['hold_and_notify', 'flag_and_route', 'log_only'],
      default: 'hold_and_notify'
    },
    WARNING: {
      type: String,
      enum: ['hold_and_notify', 'flag_and_route', 'log_only'],
      default: 'flag_and_route'
    },
    INFO: {
      type: String,
      enum: ['hold_and_notify', 'flag_and_route', 'log_only'],
      default: 'log_only'
    }
  }
}, {
  timestamps: true
});

matchConfigSchema.index({ customerId: 1 }, { unique: true });

module.exports = mongoose.model('MatchConfig', matchConfigSchema);
