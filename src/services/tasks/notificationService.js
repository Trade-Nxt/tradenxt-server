const TaskNotification = require('../../models/tasks/TaskNotification');

/**
 * Create a task notification safely (never throws).
 * @param {object} opts
 * @param {string|ObjectId} opts.recipient
 * @param {string|ObjectId|null} opts.actor
 * @param {string} opts.type
 * @param {string} opts.message
 * @param {string|ObjectId|null} [opts.workItem]
 * @param {string|ObjectId|null} [opts.project]
 */
async function notify(opts) {
  try {
    if (!opts.recipient) return;
    await TaskNotification.create({
      recipient: opts.recipient,
      actor: opts.actor || null,
      type: opts.type,
      message: opts.message,
      workItem: opts.workItem || null,
      project: opts.project || null,
    });
  } catch (err) {
    // Non-fatal — log but never crash the caller
    console.error('[notificationService] Failed to create notification:', err.message);
  }
}

/**
 * Notify all recipients in an array.
 */
async function notifyMany(recipients, opts) {
  await Promise.all(
    recipients.filter(Boolean).map(r => notify({ ...opts, recipient: r }))
  );
}

module.exports = { notify, notifyMany };
