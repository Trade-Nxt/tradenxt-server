const mongoose = require('mongoose');

const taskNotificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  type: { type: String, required: true },
  message: { type: String, required: true },
  workItem: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkItem', default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskProject', default: null },
  isRead: { type: Boolean, default: false },
}, { timestamps: true });

taskNotificationSchema.index({ recipient: 1, isRead: 1 });
taskNotificationSchema.index({ recipient: 1, createdAt: -1 });

module.exports = mongoose.model('TaskNotification', taskNotificationSchema);
