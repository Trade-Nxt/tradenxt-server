const mongoose = require('mongoose');

const employeeProfileSchema = new mongoose.Schema({
  // One profile per user — enforced by unique index below (not inline)
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  employeeId: { type: String, trim: true, default: null },
  designation: { type: String, trim: true, default: '' },
  department: { type: String, trim: true, default: '' },
  team: { type: String, trim: true, default: '' },
  reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  tasksRole: {
    type: String,
    enum: ['super_admin', 'manager', 'team_lead', 'member', 'viewer'],
    default: 'member',
  },
  joiningDate: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
  bio: { type: String, default: '' },
}, { timestamps: true });

// Single unique index — do NOT also set unique:true on the field itself
employeeProfileSchema.index({ user: 1 }, { unique: true });
employeeProfileSchema.index({ department: 1 });
employeeProfileSchema.index({ team: 1 });
employeeProfileSchema.index({ reportingManager: 1 });

module.exports = mongoose.model('EmployeeProfile', employeeProfileSchema);
