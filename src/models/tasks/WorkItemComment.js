const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  content: { type: String, required: true },
  edited: { type: Boolean, default: false },
}, { timestamps: true });

commentSchema.index({ workItem: 1 });

module.exports = mongoose.model('WorkItemComment', commentSchema);
