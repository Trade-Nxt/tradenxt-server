const mongoose = require('mongoose');

const workLogSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', required: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  workDate: { type: Date, required: true },
  hours: { type: Number, required: true, min: 0, max: 24 },
  minutes: { type: Number, default: 0, min: 0, max: 59 },
  // Total minutes for easy aggregation
  totalMinutes: { type: Number, required: true },
  description: { type: String, trim: true, default: '' },
  category: {
    type: String,
    enum: ['development', 'bug_fixing', 'testing', 'code_review', 'research', 'meetings', 'documentation', 'deployment', 'other'],
    default: 'development',
  },
  notes: { type: String, default: '' },
  // Timesheet reference (set when timesheet is created)
  timesheetWeek: { type: String, default: null }, // ISO week string e.g. "2025-W03"
}, { timestamps: true });

workLogSchema.index({ user: 1, workDate: -1 });
workLogSchema.index({ workItem: 1 });
workLogSchema.index({ project: 1 });
workLogSchema.index({ user: 1, timesheetWeek: 1 });

module.exports = mongoose.model('WorkLog', workLogSchema);
