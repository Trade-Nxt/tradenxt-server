const TaskMilestone = require('../../models/tasks/Milestone');
const { checkProjectAccess, requireProjectRole } = require('./projectController');

const USER_FIELDS = 'firstName lastName email profileImage';
const safeId = (user) => user._id === 'admin' ? null : user._id;

const POPULATE = [
  { path: 'owner', select: USER_FIELDS },
  { path: 'release', select: 'name version status' },
  { path: 'createdBy', select: USER_FIELDS },
];

const listMilestones = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status, releaseId } = req.query;
    const filter = { project: req.params.projectId };
    if (status) filter.status = status;
    if (releaseId) filter.release = releaseId;

    const milestones = await TaskMilestone.find(filter).populate(POPULATE).sort({ targetDate: 1 });
    res.json({ milestones });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch milestones' });
  }
};

const createMilestone = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const { name, description, targetDate, status, owner, release } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Milestone name is required' });
    if (!targetDate) return res.status(400).json({ error: 'Target date is required' });

    const milestone = await TaskMilestone.create({
      project: req.params.projectId,
      name: name.trim(),
      description: description || '',
      targetDate: new Date(targetDate),
      status: status || 'pending',
      owner: owner || null,
      release: release || null,
      createdBy: safeId(req.user),
    });

    const populated = await TaskMilestone.findById(milestone._id).populate(POPULATE);
    res.status(201).json({ milestone: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to create milestone' });
  }
};

const updateMilestone = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const milestone = await TaskMilestone.findOne({ _id: req.params.milestoneId, project: req.params.projectId });
    if (!milestone) return res.status(404).json({ error: 'Milestone not found' });

    const allowed = ['name', 'description', 'targetDate', 'status', 'owner', 'release'];
    allowed.forEach(f => { if (req.body[f] !== undefined) milestone[f] = req.body[f]; });
    await milestone.save();

    const populated = await TaskMilestone.findById(milestone._id).populate(POPULATE);
    res.json({ milestone: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update milestone' });
  }
};

const deleteMilestone = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin']);
    const milestone = await TaskMilestone.findOne({ _id: req.params.milestoneId, project: req.params.projectId });
    if (!milestone) return res.status(404).json({ error: 'Milestone not found' });
    await TaskMilestone.deleteOne({ _id: milestone._id });
    res.json({ message: 'Milestone deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete milestone' });
  }
};

module.exports = { listMilestones, createMilestone, updateMilestone, deleteMilestone };
