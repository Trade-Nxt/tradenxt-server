const mongoose = require('mongoose');

const productImageSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  categoryId: { type: String },
  imagePrefix: { type: String, required: true },
  status: { type: String, enum: ['pending', 'confirmed', 'failed'], default: 'pending' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  failureReason: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('ProductImage', productImageSchema);
