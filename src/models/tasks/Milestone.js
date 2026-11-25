const mongoose = require('mongoose');

const milestoneSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  release: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskRelease', default: null },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  targetDate: { type: Date, required: true },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed', 'missed'],
    default: 'pending',
  },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

milestoneSchema.index({ project: 1, targetDate: 1 });
milestoneSchema.index({ project: 1, status: 1 });

module.exports = mongoose.model('TaskMilestone', milestoneSchema);
