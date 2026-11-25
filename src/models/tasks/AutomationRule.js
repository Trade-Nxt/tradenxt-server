const mongoose = require('mongoose');

const automationRuleSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  isEnabled: { type: Boolean, default: true },

  // Trigger
  trigger: {
    event: {
      type: String,
      enum: [
        'work_item_created', 'work_item_updated', 'work_item_assigned',
        'status_changed', 'work_item_overdue', 'comment_added',
        'work_item_completed', 'sprint_started', 'sprint_completed',
        'timesheet_submitted', 'timesheet_approved', 'release_status_changed',
      ],
      required: true,
    },
  },

  // Conditions (all must match — AND logic)
  conditions: [{
    field: { type: String, required: true }, // e.g. 'type', 'priority', 'status', 'assignee'
    operator: { type: String, enum: ['equals', 'not_equals', 'in', 'not_in', 'is_empty', 'is_not_empty'], default: 'equals' },
    value: { type: mongoose.Schema.Types.Mixed },
  }],

  // Actions (executed in order)
  actions: [{
    type: {
      type: String,
      enum: [
        'set_status', 'set_priority', 'assign_to', 'add_label', 'remove_label',
        'add_comment', 'move_to_sprint', 'notify_assignee', 'notify_reporter',
        'set_due_date_offset',
      ],
      required: true,
    },
    value: { type: mongoose.Schema.Types.Mixed },
  }],

  // Execution tracking
  lastExecutedAt: { type: Date, default: null },
  executionCount: { type: Number, default: 0 },
  failureCount: { type: Number, default: 0 },
  lastError: { type: String, default: null },

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

automationRuleSchema.index({ project: 1, isEnabled: 1 });
automationRuleSchema.index({ project: 1, 'trigger.event': 1 });

module.exports = mongoose.model('AutomationRule', automationRuleSchema);
