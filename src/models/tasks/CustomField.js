const mongoose = require('mongoose');

const customFieldSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', required: true },
  name: { type: String, required: true, trim: true },
  key: { type: String, required: true, trim: true, lowercase: true },
  description: { type: String, default: '' },
  fieldType: {
    type: String,
    enum: ['text', 'textarea', 'number', 'date', 'boolean', 'dropdown', 'multiselect', 'url'],
    required: true,
  },
  required: { type: Boolean, default: false },
  defaultValue: { type: mongoose.Schema.Types.Mixed, default: null },
  options: [{ type: String, trim: true }], // for dropdown / multiselect
  displayOrder: { type: Number, default: 0 },
  applicableTypes: [{
    type: String,
    enum: ['epic', 'feature', 'story', 'task', 'bug', 'subtask', 'tech_debt', 'improvement'],
  }],
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

// Prevent duplicate keys within a project
customFieldSchema.index({ project: 1, key: 1 }, { unique: true });
customFieldSchema.index({ project: 1, isActive: 1 });

module.exports = mongoose.model('CustomField', customFieldSchema);
