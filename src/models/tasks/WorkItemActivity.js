const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  action: { type: String, required: true },
  field: { type: String, default: null },
  oldValue: { type: String, default: null },
  newValue: { type: String, default: null },
}, { timestamps: true });

activitySchema.index({ workItem: 1 });
activitySchema.index({ project: 1 });

module.exports = mongoose.model('WorkItemActivity', activitySchema);
