const mongoose = require('mongoose');

const vendorCatalogRequestSchema = new mongoose.Schema({
  vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fileName: { type: String, required: true },
  filePath: { type: String, required: true },
  fileUrl: { type: String, required: true },
  fileSize: { type: Number },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNotes: { type: String, default: '' },
}, { timestamps: true });

vendorCatalogRequestSchema.index({ vendorId: 1, createdAt: -1 });

module.exports = mongoose.model('VendorCatalogRequest', vendorCatalogRequestSchema);
