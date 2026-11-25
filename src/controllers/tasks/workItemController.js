const WorkItem = require('../../models/tasks/WorkItem');
const TaskProject = require('../../models/tasks/Project');
const WorkItemActivity = require('../../models/tasks/WorkItemActivity');
const TaskNotification = require('../../models/tasks/TaskNotification');
const { checkProjectAccess } = require('./projectController');

const USER_FIELDS = 'firstName lastName email profileImage';
const POPULATE = [
  { path: 'assignee', select: USER_FIELDS },
  { path: 'reporter', select: USER_FIELDS },
  { path: 'createdBy', select: USER_FIELDS },
  { path: 'sprint', select: 'name status' },
  { path: 'parent', select: 'itemId title type' },
  { path: 'project', select: 'name key color' },
];

const safeId = (user) => user._id === 'admin' ? null : user._id;

const listWorkItems = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status, priority, type, sprint, assignee, parent, search, page = 1, limit = 100 } = req.query;

    const filter = { project: req.params.projectId };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (type) filter.type = type;
    if (assignee) filter.assignee = assignee;
    if (parent) filter.parent = parent === 'null' ? null : parent;
    if (sprint === 'none') filter.sprint = null;
    else if (sprint) filter.sprint = sprint;
    if (search) filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { itemId: { $regex: search, $options: 'i' } },
    ];

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      WorkItem.find(filter).populate(POPULATE).sort({ order: 1, createdAt: -1 }).skip(skip).limit(Number(limit)),
      WorkItem.countDocuments(filter),
    ]);

    res.json({ items, total, page: Number(page), pages: Math.ceil(total / Number(limit)), limit: Number(limit) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch work items' });
  }
};

const getWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const item = await WorkItem.findOne({ _id: req.params.itemId, project: req.params.projectId }).populate(POPULATE);
    if (!item) return res.status(404).json({ error: 'Work item not found' });
    res.json({ item });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch work item' });
  }
};

const createWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { type, title, description, acceptanceCriteria, priority, status, sprint, parent, assignee, storyPoints, originalEstimate, startDate, dueDate, tags } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });
    if (!type) return res.status(400).json({ error: 'Type is required' });

    const project = await TaskProject.findByIdAndUpdate(
      req.params.projectId,
      { $inc: { workItemCounter: 1 } },
      { new: true }
    );
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const itemId = `${project.key}-${project.workItemCounter}`;
    const actorId = safeId(req.user);

    const item = await WorkItem.create({
      project: req.params.projectId,
      itemId,
      type,
      title: title.trim(),
      description: description || '',
      acceptanceCriteria: acceptanceCriteria || '',
      priority: priority || 'medium',
      status: status || 'new',
      sprint: sprint || null,
      parent: parent || null,
      assignee: assignee || null,
      reporter: actorId,
      storyPoints: storyPoints != null && storyPoints !== '' ? Number(storyPoints) : null,
      originalEstimate: originalEstimate || null,
      startDate: startDate || null,
      dueDate: dueDate || null,
      tags: Array.isArray(tags) ? tags : [],
      createdBy: actorId,
    });

    if (actorId) {
      await WorkItemActivity.create({
        workItem: item._id, project: req.params.projectId,
        actor: actorId, action: 'created work item',
      }).catch(() => {});
    }

    if (assignee && actorId && assignee.toString() !== actorId.toString()) {
      await TaskNotification.create({
        recipient: assignee, actor: actorId, type: 'assigned',
        message: `${req.user.firstName} assigned you to ${itemId}: ${title}`,
        workItem: item._id, project: req.params.projectId,
      }).catch(() => {});
    }

    const populated = await WorkItem.findById(item._id).populate(POPULATE);
    res.status(201).json({ item: populated });
  } catch (err) {
    console.error('[createWorkItem]', err);
    res.status(500).json({ error: err.message || 'Failed to create work item' });
  }
};

const updateWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const item = await WorkItem.findOne({ _id: req.params.itemId, project: req.params.projectId });
    if (!item) return res.status(404).json({ error: 'Work item not found' });

    const allowed = ['title', 'description', 'acceptanceCriteria', 'type', 'priority', 'status', 'sprint', 'parent', 'assignee', 'storyPoints', 'originalEstimate', 'remainingEstimate', 'completedWork', 'startDate', 'dueDate', 'tags'];
    const actorId = safeId(req.user);
    const changes = [];

    for (const field of allowed) {
      if (req.body[field] === undefined) continue;
      const oldVal = String(item[field] ?? '');
      const newVal = String(req.body[field] ?? '');
      if (oldVal !== newVal) {
        changes.push({ field, oldValue: oldVal, newValue: newVal });
        item[field] = req.body[field] === '' ? null : req.body[field];
      }
    }

    if (item.status === 'closed' && !item.completedAt) item.completedAt = new Date();
    await item.save();

    if (changes.length && actorId) {
      await WorkItemActivity.insertMany(changes.map(c => ({
        workItem: item._id, project: req.params.projectId, actor: actorId,
        action: `updated ${c.field}`, field: c.field, oldValue: c.oldValue, newValue: c.newValue,
      }))).catch(() => {});
    }

    const newAssignee = req.body.assignee;
    if (newAssignee && actorId && newAssignee !== item.assignee?.toString() && newAssignee !== actorId.toString()) {
      await TaskNotification.create({
        recipient: newAssignee, actor: actorId, type: 'assigned',
        message: `${req.user.firstName} assigned you to ${item.itemId}: ${item.title}`,
        workItem: item._id, project: req.params.projectId,
      }).catch(() => {});
    }

    const populated = await WorkItem.findById(item._id).populate(POPULATE);
    res.json({ item: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[updateWorkItem]', err);
    res.status(500).json({ error: err.message || 'Failed to update work item' });
  }
};

const updateStatus = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status } = req.body;
    const validStatuses = ['new', 'approved', 'active', 'in_review', 'testing', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const item = await WorkItem.findOne({ _id: req.params.itemId, project: req.params.projectId });
    if (!item) return res.status(404).json({ error: 'Work item not found' });

    const oldStatus = item.status;
    item.status = status;
    if (status === 'closed' && !item.completedAt) item.completedAt = new Date();
    await item.save();

    const actorId = safeId(req.user);
    if (actorId) {
      await WorkItemActivity.create({
        workItem: item._id, project: req.params.projectId, actor: actorId,
        action: 'changed status', field: 'status', oldValue: oldStatus, newValue: status,
      }).catch(() => {});
    }

    const populated = await WorkItem.findById(item._id).populate(POPULATE);
    res.json({ item: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update status' });
  }
};

const deleteWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const item = await WorkItem.findOne({ _id: req.params.itemId, project: req.params.projectId });
    if (!item) return res.status(404).json({ error: 'Work item not found' });
    await WorkItem.deleteOne({ _id: item._id });
    await WorkItem.updateMany({ parent: item._id }, { $set: { parent: null } });
    res.json({ message: 'Work item deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete work item' });
  }
};

const getMyWork = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (!uid) return res.json({ items: [] });
    const { status, limit = 100 } = req.query;
    const filter = { assignee: uid };
    if (status) filter.status = status;
    const items = await WorkItem.find(filter).populate(POPULATE).sort({ updatedAt: -1 }).limit(Number(limit));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch work' });
  }
};

const searchItems = async (req, res) => {
  try {
    const { q, projectId, limit = 20 } = req.query;
    if (!q) return res.json({ items: [] });
    const filter = { $or: [{ title: { $regex: q, $options: 'i' } }, { itemId: { $regex: q, $options: 'i' } }] };
    if (projectId) filter.project = projectId;
    const items = await WorkItem.find(filter).populate(POPULATE).limit(Number(limit));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: 'Search failed' });
  }
};

// ── Bulk update ───────────────────────────────────────────────────────────────
const bulkUpdateWorkItems = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { itemIds, updates } = req.body;
    if (!Array.isArray(itemIds) || itemIds.length === 0) return res.status(400).json({ error: 'itemIds array required' });
    if (!updates || typeof updates !== 'object') return res.status(400).json({ error: 'updates object required' });

    const allowed = ['status', 'priority', 'assignee', 'sprint', 'dueDate', 'tags'];
    const safeUpdates = {};
    for (const key of allowed) {
      if (updates[key] !== undefined) safeUpdates[key] = updates[key] === '' ? null : updates[key];
    }
    if (Object.keys(safeUpdates).length === 0) return res.status(400).json({ error: 'No valid fields to update' });

    const actorId = safeId(req.user);
    await WorkItem.updateMany(
      { _id: { $in: itemIds }, project: req.params.projectId },
      { $set: safeUpdates }
    );

    if (actorId && safeUpdates.status) {
      const activities = itemIds.map(id => ({
        workItem: id, project: req.params.projectId, actor: actorId,
        action: 'bulk updated status', field: 'status', newValue: safeUpdates.status,
      }));
      await WorkItemActivity.insertMany(activities).catch(() => {});
    }

    res.json({ updated: itemIds.length, updates: safeUpdates });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Bulk update failed' });
  }
};

// ── Reorder (persist order within column) ─────────────────────────────────────
const reorderWorkItems = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { orderedIds } = req.body; // array of item IDs in desired order
    if (!Array.isArray(orderedIds)) return res.status(400).json({ error: 'orderedIds array required' });
    const ops = orderedIds.map((id, idx) => ({
      updateOne: { filter: { _id: id, project: req.params.projectId }, update: { $set: { order: idx } } }
    }));
    if (ops.length) await WorkItem.bulkWrite(ops);
    res.json({ reordered: orderedIds.length });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Reorder failed' });
  }
};

module.exports = { listWorkItems, getWorkItem, createWorkItem, updateWorkItem, updateStatus, deleteWorkItem, getMyWork, searchItems, bulkUpdateWorkItems, reorderWorkItems };
