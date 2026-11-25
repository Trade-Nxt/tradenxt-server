const mongoose = require('mongoose');

const workItemReleaseSchema = new mongoose.Schema({
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  release: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskRelease', required: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

workItemReleaseSchema.index({ workItem: 1, release: 1 }, { unique: true });
workItemReleaseSchema.index({ release: 1 });
workItemReleaseSchema.index({ project: 1 });

module.exports = mongoose.model('WorkItemRelease', workItemReleaseSchema);
