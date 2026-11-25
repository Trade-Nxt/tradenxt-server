const mongoose = require('mongoose');

const workItemSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  itemId: { type: String, required: true },
  type: {
    type: String,
    enum: ['epic', 'feature', 'story', 'task', 'bug', 'subtask', 'tech_debt', 'improvement'],
    required: true
  },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  acceptanceCriteria: { type: String, default: '' },
  status: {
    type: String,
    enum: ['new', 'approved', 'active', 'in_review', 'testing', 'resolved', 'closed'],
    default: 'new'
  },
  priority: { type: String, enum: ['critical', 'high', 'medium', 'low'], default: 'medium' },
  sprint: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskSprint', default: null },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', default: null },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  storyPoints: { type: Number, default: null },
  originalEstimate: { type: Number, default: null },
  remainingEstimate: { type: Number, default: null },
  completedWork: { type: Number, default: 0 },
  startDate: { type: Date, default: null },
  dueDate: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  tags: [{ type: String, trim: true }],
  order: { type: Number, default: 0 },
  // Timestamps for cycle/lead time calculations
  startedAt: { type: Date, default: null },   // when status first moved to 'active'
  // Custom field values: { fieldKey: value }
  customFields: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

workItemSchema.index({ project: 1, itemId: 1 }, { unique: true });
workItemSchema.index({ project: 1, sprint: 1 });
workItemSchema.index({ project: 1, status: 1 });
workItemSchema.index({ assignee: 1 });
workItemSchema.index({ parent: 1 });

module.exports = mongoose.model('WorkItem', workItemSchema);
