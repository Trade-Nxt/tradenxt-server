const TaskSprint = require('../../models/tasks/Sprint');
const WorkItem = require('../../models/tasks/WorkItem');
const { checkProjectAccess } = require('./projectController');

const USER_FIELDS = 'firstName lastName email profileImage';
const safeId = (user) => user._id === 'admin' ? null : user._id;

const listSprints = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprints = await TaskSprint.find({ project: req.params.projectId })
      .populate('owner', USER_FIELDS)
      .populate('createdBy', USER_FIELDS)
      .sort({ createdAt: 1 });

    const enriched = await Promise.all(sprints.map(async s => {
      const items = await WorkItem.find({ project: req.params.projectId, sprint: s._id });
      const totalPoints = items.reduce((sum, i) => sum + (i.storyPoints || 0), 0);
      const completedItems = items.filter(i => ['resolved', 'closed'].includes(i.status));
      const completedPoints = completedItems.reduce((sum, i) => sum + (i.storyPoints || 0), 0);
      return { ...s.toObject(), totalItems: items.length, completedItems: completedItems.length, totalPoints, completedPoints };
    }));

    res.json({ sprints: enriched });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch sprints' });
  }
};

const getSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprint = await TaskSprint.findOne({ _id: req.params.sprintId, project: req.params.projectId })
      .populate('owner', USER_FIELDS).populate('createdBy', USER_FIELDS);
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });
    res.json({ sprint });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch sprint' });
  }
};

const createSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { name, goal, startDate, endDate, capacity } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Sprint name is required' });

    const sprint = await TaskSprint.create({
      project: req.params.projectId,
      name: name.trim(),
      goal: goal || '',
      startDate: startDate || null,
      endDate: endDate || null,
      capacity: capacity || null,
      createdBy: safeId(req.user),
    });
    res.status(201).json({ sprint });
  } catch (err) {
    console.error('[createSprint]', err);
    res.status(500).json({ error: err.message || 'Failed to create sprint' });
  }
};

const updateSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprint = await TaskSprint.findOne({ _id: req.params.sprintId, project: req.params.projectId });
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });

    const allowed = ['name', 'goal', 'startDate', 'endDate', 'capacity', 'owner', 'retrospectiveNotes'];
    allowed.forEach(f => { if (req.body[f] !== undefined) sprint[f] = req.body[f]; });
    await sprint.save();
    res.json({ sprint });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update sprint' });
  }
};

const deleteSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprint = await TaskSprint.findOne({ _id: req.params.sprintId, project: req.params.projectId });
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });
    if (sprint.status === 'active') return res.status(400).json({ error: 'Cannot delete an active sprint. Complete it first.' });

    await WorkItem.updateMany({ sprint: sprint._id }, { $set: { sprint: null } });
    await TaskSprint.deleteOne({ _id: sprint._id });
    res.json({ message: 'Sprint deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete sprint' });
  }
};

const startSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprint = await TaskSprint.findOne({ _id: req.params.sprintId, project: req.params.projectId });
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });
    if (sprint.status !== 'planned') return res.status(400).json({ error: 'Only planned sprints can be started' });

    const activeSprint = await TaskSprint.findOne({ project: req.params.projectId, status: 'active' });
    if (activeSprint) return res.status(400).json({ error: 'Another sprint is already active. Complete it first.' });

    sprint.status = 'active';
    if (!sprint.startDate) sprint.startDate = new Date();
    await sprint.save();
    res.json({ sprint });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to start sprint' });
  }
};

const completeSprint = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprint = await TaskSprint.findOne({ _id: req.params.sprintId, project: req.params.projectId });
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });
    if (sprint.status !== 'active') return res.status(400).json({ error: 'Only active sprints can be completed' });

    // Move unfinished items back to backlog
    const { moveUnfinished = true, retrospectiveNotes } = req.body;
    if (moveUnfinished !== false) {
      await WorkItem.updateMany(
        { sprint: sprint._id, status: { $nin: ['resolved', 'closed'] } },
        { $set: { sprint: null } }
      );
    }

    sprint.status = 'completed';
    sprint.completedAt = new Date();
    if (!sprint.endDate) sprint.endDate = new Date();
    if (retrospectiveNotes) sprint.retrospectiveNotes = retrospectiveNotes;
    await sprint.save();
    res.json({ sprint });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to complete sprint' });
  }
};

module.exports = { listSprints, getSprint, createSprint, updateSprint, deleteSprint, startSprint, completeSprint };
