const mongoose = require('mongoose');

// Represents a relationship between two work items
const workItemRelationSchema = new mongoose.Schema({
  sourceItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  targetItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  // Relation type from the perspective of sourceItem
  relationType: {
    type: String,
    enum: ['blocks', 'blocked_by', 'relates_to', 'duplicates', 'is_duplicated_by', 'depends_on', 'is_depended_on_by'],
    required: true,
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

workItemRelationSchema.index({ sourceItem: 1 });
workItemRelationSchema.index({ targetItem: 1 });
workItemRelationSchema.index({ project: 1 });
// Prevent duplicate relations of the same type between the same items
workItemRelationSchema.index({ sourceItem: 1, targetItem: 1, relationType: 1 }, { unique: true });

module.exports = mongoose.model('WorkItemRelation', workItemRelationSchema);
