const mongoose = require('mongoose');

const sprintSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  name: { type: String, required: true, trim: true },
  goal: { type: String, default: '' },
  status: { type: String, enum: ['planned', 'active', 'completed'], default: 'planned' },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // Capacity in hours (total team capacity for the sprint)
  capacity: { type: Number, default: null },
  // Retrospective notes added when completing the sprint
  retrospectiveNotes: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

sprintSchema.index({ project: 1, status: 1 });
sprintSchema.index({ project: 1, startDate: 1 });

module.exports = mongoose.model('TaskSprint', sprintSchema);
