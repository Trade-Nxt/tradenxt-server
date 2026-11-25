const mongoose = require('mongoose');

const timesheetSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  weekStart: { type: Date, required: true }, // Monday of the week
  weekEnd: { type: Date, required: true },   // Sunday of the week
  weekKey: { type: String, required: true }, // e.g. "2025-W03"
  status: {
    type: String,
    enum: ['draft', 'submitted', 'approved', 'rejected', 'changes_requested'],
    default: 'draft',
  },
  totalMinutes: { type: Number, default: 0 },
  submittedAt: { type: Date, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewComment: { type: String, default: '' },
}, { timestamps: true });

timesheetSchema.index({ user: 1, weekKey: 1 }, { unique: true });
timesheetSchema.index({ status: 1 });
timesheetSchema.index({ reviewedBy: 1 });

module.exports = mongoose.model('Timesheet', timesheetSchema);
