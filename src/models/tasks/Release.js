const mongoose = require('mongoose');

const releaseSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  name: { type: String, required: true, trim: true },
  version: { type: String, trim: true, default: '' },
  description: { type: String, default: '' },
  status: {
    type: String,
    enum: ['planning', 'in_progress', 'testing', 'ready_for_release', 'released', 'cancelled'],
    default: 'planning',
  },
  plannedDate: { type: Date, default: null },
  actualDate: { type: Date, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  releaseNotes: { type: String, default: '' },
  isArchived: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

releaseSchema.index({ project: 1, status: 1 });
releaseSchema.index({ project: 1, plannedDate: 1 });

module.exports = mongoose.model('TaskRelease', releaseSchema);
