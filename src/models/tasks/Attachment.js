const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', default: null },
  // Storage info
  storageProvider: { type: String, enum: ['local', 's3'], default: 'local' },
  storageKey: { type: String, required: true }, // path on disk or S3 key
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

attachmentSchema.index({ workItem: 1 });
attachmentSchema.index({ project: 1 });

module.exports = mongoose.model('TaskAttachment', attachmentSchema);
