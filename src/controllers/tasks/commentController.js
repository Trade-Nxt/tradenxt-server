const WorkItemComment = require('../../models/tasks/WorkItemComment');
const WorkItemActivity = require('../../models/tasks/WorkItemActivity');
const WorkItem = require('../../models/tasks/WorkItem');
const TaskNotification = require('../../models/tasks/TaskNotification');
const { checkProjectAccess } = require('./projectController');

const USER_FIELDS = 'firstName lastName email profileImage';
const safeId = (user) => user._id === 'admin' ? null : user._id;

const listComments = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const comments = await WorkItemComment.find({ workItem: req.params.itemId })
      .populate('author', USER_FIELDS)
      .sort({ createdAt: 1 });
    res.json({ comments });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
};

const createComment = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

    const actorId = safeId(req.user);

    const comment = await WorkItemComment.create({
      workItem: req.params.itemId,
      author: actorId,
      content: content.trim(),
    });

    if (actorId) {
      await WorkItemActivity.create({
        workItem: req.params.itemId, project: req.params.projectId,
        actor: actorId, action: 'added a comment',
      }).catch(() => {});
    }

    const item = await WorkItem.findById(req.params.itemId).select('assignee itemId title');
    if (item?.assignee && actorId && item.assignee.toString() !== actorId.toString()) {
      await TaskNotification.create({
        recipient: item.assignee, actor: actorId, type: 'comment',
        message: `${req.user.firstName} commented on ${item.itemId}: ${item.title}`,
        workItem: item._id, project: req.params.projectId,
      }).catch(() => {});
    }

    const populated = await WorkItemComment.findById(comment._id).populate('author', USER_FIELDS);
    res.status(201).json({ comment: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[createComment]', err);
    res.status(500).json({ error: err.message || 'Failed to create comment' });
  }
};

const updateComment = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const comment = await WorkItemComment.findById(req.params.commentId);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    const actorId = safeId(req.user);
    if (actorId && comment.author && comment.author.toString() !== actorId.toString() && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: "Cannot edit another user's comment" });
    }
    comment.content = req.body.content?.trim() || comment.content;
    comment.edited = true;
    await comment.save();
    const populated = await WorkItemComment.findById(comment._id).populate('author', USER_FIELDS);
    res.json({ comment: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update comment' });
  }
};

const deleteComment = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const comment = await WorkItemComment.findById(req.params.commentId);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    const actorId = safeId(req.user);
    if (actorId && comment.author && comment.author.toString() !== actorId.toString() && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: "Cannot delete another user's comment" });
    }
    await WorkItemComment.deleteOne({ _id: comment._id });
    res.json({ message: 'Comment deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete comment' });
  }
};

const listActivity = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const activity = await WorkItemActivity.find({ workItem: req.params.itemId })
      .populate('actor', USER_FIELDS)
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ activity });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
};

const listNotifications = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (!uid) return res.json({ notifications: [], unreadCount: 0 });

    const { limit = 20, unread } = req.query;
    const filter = { recipient: uid };
    if (unread === 'true') filter.isRead = false;

    const notifications = await TaskNotification.find(filter)
      .populate('actor', USER_FIELDS)
      .populate('workItem', 'itemId title')
      .populate('project', 'name key')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    const unreadCount = await TaskNotification.countDocuments({ recipient: uid, isRead: false });
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

const markNotificationRead = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (uid) await TaskNotification.findOneAndUpdate({ _id: req.params.id, recipient: uid }, { isRead: true });
    res.json({ message: 'Marked as read' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification' });
  }
};

const markAllNotificationsRead = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (uid) await TaskNotification.updateMany({ recipient: uid, isRead: false }, { isRead: true });
    res.json({ message: 'All marked as read' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications' });
  }
};

module.exports = {
  listComments, createComment, updateComment, deleteComment,
  listActivity, listNotifications, markNotificationRead, markAllNotificationsRead,
};
