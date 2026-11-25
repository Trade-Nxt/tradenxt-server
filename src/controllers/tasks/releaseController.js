const TaskRelease = require('../../models/tasks/Release');
const WorkItemRelease = require('../../models/tasks/WorkItemRelease');
const WorkItem = require('../../models/tasks/WorkItem');
const { checkProjectAccess, requireProjectRole } = require('./projectController');

const USER_FIELDS = 'firstName lastName email profileImage';
const safeId = (user) => user._id === 'admin' ? null : user._id;

const POPULATE = [
  { path: 'owner', select: USER_FIELDS },
  { path: 'createdBy', select: USER_FIELDS },
];

// ── List releases ─────────────────────────────────────────────────────────────
const listReleases = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status, includeArchived } = req.query;
    const filter = { project: req.params.projectId };
    if (status) filter.status = status;
    if (!includeArchived || includeArchived === 'false') filter.isArchived = false;

    const releases = await TaskRelease.find(filter).populate(POPULATE).sort({ plannedDate: 1, createdAt: -1 });

    // Enrich with work item counts
    const enriched = await Promise.all(releases.map(async (r) => {
      const associations = await WorkItemRelease.find({ release: r._id }).populate({
        path: 'workItem', select: 'status type storyPoints dueDate',
      });
      const items = associations.map(a => a.workItem).filter(Boolean);
      const total = items.length;
      const completed = items.filter(i => ['resolved', 'closed'].includes(i.status)).length;
      const openBugs = items.filter(i => i.type === 'bug' && !['resolved', 'closed'].includes(i.status)).length;
      const overdue = items.filter(i => i.dueDate && new Date(i.dueDate) < new Date() && !['resolved', 'closed'].includes(i.status)).length;
      const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
      return { ...r.toObject(), totalItems: total, completedItems: completed, openBugs, overdueItems: overdue, completionPct };
    }));

    res.json({ releases: enriched });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch releases' });
  }
};

// ── Get single release ────────────────────────────────────────────────────────
const getRelease = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const release = await TaskRelease.findOne({ _id: req.params.releaseId, project: req.params.projectId }).populate(POPULATE);
    if (!release) return res.status(404).json({ error: 'Release not found' });

    // Get associated work items
    const associations = await WorkItemRelease.find({ release: release._id })
      .populate({
        path: 'workItem',
        select: 'itemId title type status priority storyPoints dueDate assignee sprint',
        populate: [
          { path: 'assignee', select: USER_FIELDS },
          { path: 'sprint', select: 'name status' },
        ],
      });

    const workItems = associations.map(a => a.workItem).filter(Boolean);
    const total = workItems.length;
    const completed = workItems.filter(i => ['resolved', 'closed'].includes(i.status)).length;
    const openBugs = workItems.filter(i => i.type === 'bug' && !['resolved', 'closed'].includes(i.status)).length;
    const overdue = workItems.filter(i => i.dueDate && new Date(i.dueDate) < new Date() && !['resolved', 'closed'].includes(i.status)).length;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

    res.json({
      release: {
        ...release.toObject(),
        totalItems: total, completedItems: completed, openBugs, overdueItems: overdue, completionPct,
      },
      workItems,
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch release' });
  }
};

// ── Create release ────────────────────────────────────────────────────────────
const createRelease = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const { name, version, description, status, plannedDate, owner, releaseNotes } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Release name is required' });

    const release = await TaskRelease.create({
      project: req.params.projectId,
      name: name.trim(),
      version: version || '',
      description: description || '',
      status: status || 'planning',
      plannedDate: plannedDate || null,
      owner: owner || null,
      releaseNotes: releaseNotes || '',
      createdBy: safeId(req.user),
    });

    const populated = await TaskRelease.findById(release._id).populate(POPULATE);
    res.status(201).json({ release: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to create release' });
  }
};

// ── Update release ────────────────────────────────────────────────────────────
const updateRelease = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const release = await TaskRelease.findOne({ _id: req.params.releaseId, project: req.params.projectId });
    if (!release) return res.status(404).json({ error: 'Release not found' });

    const allowed = ['name', 'version', 'description', 'status', 'plannedDate', 'actualDate', 'owner', 'releaseNotes', 'isArchived'];
    allowed.forEach(f => { if (req.body[f] !== undefined) release[f] = req.body[f]; });

    // Auto-set actualDate when released
    if (req.body.status === 'released' && !release.actualDate) release.actualDate = new Date();
    await release.save();

    const populated = await TaskRelease.findById(release._id).populate(POPULATE);
    res.json({ release: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update release' });
  }
};

// ── Delete release ────────────────────────────────────────────────────────────
const deleteRelease = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin']);
    const release = await TaskRelease.findOne({ _id: req.params.releaseId, project: req.params.projectId });
    if (!release) return res.status(404).json({ error: 'Release not found' });
    await Promise.all([
      TaskRelease.deleteOne({ _id: release._id }),
      WorkItemRelease.deleteMany({ release: release._id }),
    ]);
    res.json({ message: 'Release deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete release' });
  }
};

// ── Add work item to release ──────────────────────────────────────────────────
const addWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { workItemId } = req.body;
    if (!workItemId) return res.status(400).json({ error: 'workItemId is required' });

    const item = await WorkItem.findOne({ _id: workItemId, project: req.params.projectId });
    if (!item) return res.status(404).json({ error: 'Work item not found' });

    const existing = await WorkItemRelease.findOne({ workItem: workItemId, release: req.params.releaseId });
    if (existing) return res.status(400).json({ error: 'Work item already in this release' });

    await WorkItemRelease.create({
      workItem: workItemId,
      release: req.params.releaseId,
      project: req.params.projectId,
      addedBy: safeId(req.user),
    });

    res.status(201).json({ message: 'Work item added to release' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to add work item to release' });
  }
};

// ── Remove work item from release ─────────────────────────────────────────────
const removeWorkItem = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    await WorkItemRelease.deleteOne({ workItem: req.params.workItemId, release: req.params.releaseId });
    res.json({ message: 'Work item removed from release' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to remove work item from release' });
  }
};

// ── Generate release notes ────────────────────────────────────────────────────
const generateReleaseNotes = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const release = await TaskRelease.findOne({ _id: req.params.releaseId, project: req.params.projectId });
    if (!release) return res.status(404).json({ error: 'Release not found' });

    const associations = await WorkItemRelease.find({ release: release._id })
      .populate({ path: 'workItem', select: 'itemId title type status' });

    const items = associations.map(a => a.workItem).filter(Boolean);
    const completed = items.filter(i => ['resolved', 'closed'].includes(i.status));

    const features = completed.filter(i => ['feature', 'story', 'improvement'].includes(i.type));
    const bugs = completed.filter(i => i.type === 'bug');
    const other = completed.filter(i => !['feature', 'story', 'improvement', 'bug'].includes(i.type));

    const lines = [`# ${release.name}${release.version ? ` v${release.version}` : ''}\n`];
    if (features.length) {
      lines.push('## Features & Improvements');
      features.forEach(i => lines.push(`- [${i.itemId}] ${i.title}`));
      lines.push('');
    }
    if (bugs.length) {
      lines.push('## Bug Fixes');
      bugs.forEach(i => lines.push(`- [${i.itemId}] ${i.title}`));
      lines.push('');
    }
    if (other.length) {
      lines.push('## Other Changes');
      other.forEach(i => lines.push(`- [${i.itemId}] ${i.title}`));
    }

    res.json({ releaseNotes: lines.join('\n'), grouped: { features, bugs, other } });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to generate release notes' });
  }
};

module.exports = {
  listReleases, getRelease, createRelease, updateRelease, deleteRelease,
  addWorkItem, removeWorkItem, generateReleaseNotes,
};
