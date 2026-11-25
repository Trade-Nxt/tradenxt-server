const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  key: { type: String, required: true, uppercase: true, trim: true, maxlength: 10 },
  description: { type: String, default: '' },
  color: { type: String, default: '#6366f1' },
  icon: { type: String, default: null },
  status: { type: String, enum: ['active', 'archived', 'completed'], default: 'active' },
  visibility: { type: String, enum: ['private', 'internal', 'public'], default: 'internal' },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  startDate: { type: Date, default: null },
  targetDate: { type: Date, default: null },
  workItemCounter: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

projectSchema.index({ key: 1 }, { unique: true });
projectSchema.index({ owner: 1 });

module.exports = mongoose.model('TaskProject', projectSchema);
