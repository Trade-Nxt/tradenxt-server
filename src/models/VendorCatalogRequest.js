const mongoose = require('mongoose');

const vendorCatalogRequestSchema = new mongoose.Schema({
  vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fileName: { type: String, required: true },
  filePath: { type: String, required: true },
  fileUrl: { type: String, required: true },
  fileSize: { type: Number },
}, { timestamps: true });

vendorCatalogRequestSchema.index({ vendorId: 1, createdAt: -1 });

module.exports = mongoose.model('VendorCatalogRequest', vendorCatalogRequestSchema);
