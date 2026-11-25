const TaskProject = require('../../models/tasks/Project');
const TaskProjectMember = require('../../models/tasks/ProjectMember');
const WorkItem = require('../../models/tasks/WorkItem');
const TaskSprint = require('../../models/tasks/Sprint');

const USER_FIELDS = 'firstName lastName email profileImage';

// Returns null for the hardcoded 'admin' string user, real ObjectId otherwise
const safeId = (user) => user._id === 'admin' ? null : user._id;

async function checkProjectAccess(user, projectId) {
  if (user.role === 'super_admin') return;
  const uid = safeId(user);
  if (!uid) return; // hardcoded admin — full access
  const project = await TaskProject.findById(projectId).select('owner');
  if (!project) { const e = new Error('Project not found'); e.status = 404; throw e; }
  if (project.owner && project.owner.toString() === uid.toString()) return;
  const member = await TaskProjectMember.findOne({ project: projectId, user: uid });
  if (!member) { const e = new Error('Access denied'); e.status = 403; throw e; }
}

async function requireProjectRole(user, projectId, roles) {
  if (user.role === 'super_admin') return;
  const uid = safeId(user);
  if (!uid) return; // hardcoded admin — full access
  const project = await TaskProject.findById(projectId).select('owner');
  if (!project) { const e = new Error('Project not found'); e.status = 404; throw e; }
  if (project.owner && project.owner.toString() === uid.toString()) return;
  const member = await TaskProjectMember.findOne({ project: projectId, user: uid });
  if (!member || !roles.includes(member.role)) { const e = new Error('Insufficient permissions'); e.status = 403; throw e; }
}

const enrichProject = async (p) => {
  const [memberCount, workItemCount, openCount] = await Promise.all([
    TaskProjectMember.countDocuments({ project: p._id }),
    WorkItem.countDocuments({ project: p._id }),
    WorkItem.countDocuments({ project: p._id, status: { $nin: ['resolved', 'closed'] } }),
  ]);
  const activeSprint = await TaskSprint.findOne({ project: p._id, status: 'active' }).select('name');
  return { ...p.toObject(), memberCount, workItemCount, openCount, activeSprintName: activeSprint?.name || null };
};

const listProjects = async (req, res) => {
  try {
    const uid = safeId(req.user);
    const isSuperAdmin = req.user.role === 'super_admin';

    const { status, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (search) filter.name = { $regex: search, $options: 'i' };

    // super_admin and hardcoded admin see all projects
    if (!isSuperAdmin && uid) {
      const memberships = await TaskProjectMember.find({ user: uid }).select('project');
      const memberIds = memberships.map(m => m.project.toString());
      const owned = await TaskProject.find({ owner: uid }).select('_id');
      const ownedIds = owned.map(p => p._id.toString());
      const allIds = [...new Set([...memberIds, ...ownedIds])];
      filter._id = { $in: allIds };
    }

    const projects = await TaskProject.find(filter)
      .populate('owner', USER_FIELDS)
      .populate('createdBy', USER_FIELDS)
      .sort({ updatedAt: -1 })
      .limit(100);

    const enriched = await Promise.all(projects.map(enrichProject));
    res.json({ projects: enriched });
  } catch (err) {
    console.error('[listProjects]', err);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
};

const getProject = async (req, res) => {
  try {
    const project = await TaskProject.findById(req.params.id)
      .populate('owner', USER_FIELDS)
      .populate('createdBy', USER_FIELDS);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    await checkProjectAccess(req.user, project._id);
    res.json({ project });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch project' });
  }
};

const createProject = async (req, res) => {
  try {
    const { name, key, description, color, visibility, startDate, targetDate } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
    if (!key?.trim()) return res.status(400).json({ error: 'Key is required' });

    const existing = await TaskProject.findOne({ key: key.toUpperCase().trim() });
    if (existing) return res.status(400).json({ error: `Project key "${key.toUpperCase()}" already exists` });

    const uid = safeId(req.user);

    const project = await TaskProject.create({
      name: name.trim(),
      key: key.toUpperCase().trim(),
      description: description || '',
      color: color || '#6366f1',
      visibility: visibility || 'internal',
      startDate: startDate || null,
      targetDate: targetDate || null,
      owner: uid || null,
      createdBy: uid || null,
    });

    if (uid) {
      await TaskProjectMember.create({ project: project._id, user: uid, role: 'project_admin', addedBy: uid });
    }

    const populated = await TaskProject.findById(project._id)
      .populate('owner', USER_FIELDS)
      .populate('createdBy', USER_FIELDS);
    res.status(201).json({ project: populated });
  } catch (err) {
    console.error('[createProject]', err);
    if (err.code === 11000) return res.status(400).json({ error: 'Project key already exists' });
    res.status(500).json({ error: err.message || 'Failed to create project' });
  }
};

const updateProject = async (req, res) => {
  try {
    const project = await TaskProject.findById(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    await requireProjectRole(req.user, project._id, ['project_admin', 'project_manager']);

    const allowed = ['name', 'description', 'color', 'icon', 'status', 'visibility', 'startDate', 'targetDate'];
    allowed.forEach(f => { if (req.body[f] !== undefined) project[f] = req.body[f]; });
    await project.save();

    const populated = await TaskProject.findById(project._id)
      .populate('owner', USER_FIELDS)
      .populate('createdBy', USER_FIELDS);
    res.json({ project: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update project' });
  }
};

const deleteProject = async (req, res) => {
  try {
    const project = await TaskProject.findById(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    await requireProjectRole(req.user, project._id, ['project_admin']);

    await Promise.all([
      TaskProject.deleteOne({ _id: project._id }),
      TaskProjectMember.deleteMany({ project: project._id }),
      WorkItem.deleteMany({ project: project._id }),
      TaskSprint.deleteMany({ project: project._id }),
    ]);
    res.json({ message: 'Project deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete project' });
  }
};

const getProjectStats = async (req, res) => {
  try {
    const { id } = req.params;
    await checkProjectAccess(req.user, id);

    const [total, open, active, resolved, closed, bugs, memberCount] = await Promise.all([
      WorkItem.countDocuments({ project: id }),
      WorkItem.countDocuments({ project: id, status: 'new' }),
      WorkItem.countDocuments({ project: id, status: 'active' }),
      WorkItem.countDocuments({ project: id, status: 'resolved' }),
      WorkItem.countDocuments({ project: id, status: 'closed' }),
      WorkItem.countDocuments({ project: id, type: 'bug', status: { $nin: ['resolved', 'closed'] } }),
      TaskProjectMember.countDocuments({ project: id }),
    ]);

    const activeSprint = await TaskSprint.findOne({ project: id, status: 'active' });
    let sprintStats = null;
    if (activeSprint) {
      const sprintItems = await WorkItem.find({ project: id, sprint: activeSprint._id });
      const totalPts = sprintItems.reduce((s, i) => s + (i.storyPoints || 0), 0);
      const doneItems = sprintItems.filter(i => ['resolved', 'closed'].includes(i.status));
      const donePts = doneItems.reduce((s, i) => s + (i.storyPoints || 0), 0);
      sprintStats = { name: activeSprint.name, total: sprintItems.length, completed: doneItems.length, totalPoints: totalPts, completedPoints: donePts };
    }

    res.json({ stats: { total, open, active, resolved, closed, bugs, memberCount, activeSprint: sprintStats } });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

const getMembers = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.id);
    const members = await TaskProjectMember.find({ project: req.params.id })
      .populate('user', USER_FIELDS)
      .populate('addedBy', USER_FIELDS)
      .sort({ createdAt: 1 });
    res.json({ members });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch members' });
  }
};

const addMember = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.id, ['project_admin', 'project_manager']);
    const { userId, role } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });

    const existing = await TaskProjectMember.findOne({ project: req.params.id, user: userId });
    if (existing) return res.status(400).json({ error: 'User is already a member' });

    const addedBy = safeId(req.user);
    const member = await TaskProjectMember.create({
      project: req.params.id, user: userId,
      role: role || 'developer',
      addedBy: addedBy || null,
    });
    const populated = await TaskProjectMember.findById(member._id).populate('user', USER_FIELDS);
    res.status(201).json({ member: populated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to add member' });
  }
};

const updateMember = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.id, ['project_admin', 'project_manager']);
    const member = await TaskProjectMember.findOneAndUpdate(
      { project: req.params.id, user: req.params.userId },
      { role: req.body.role },
      { new: true }
    ).populate('user', USER_FIELDS);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    res.json({ member });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update member' });
  }
};

const removeMember = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.id, ['project_admin', 'project_manager']);
    await TaskProjectMember.deleteOne({ project: req.params.id, user: req.params.userId });
    res.json({ message: 'Member removed' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to remove member' });
  }
};

// Returns project members enriched with EmployeeProfile data for the assignee picker
const EmployeeProfile = require('../../models/tasks/EmployeeProfile');
const WorkLog = require('../../models/tasks/WorkLog');

const getAssignees = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.id);
    const { search } = req.query;

    const members = await TaskProjectMember.find({ project: req.params.id })
      .populate('user', 'firstName lastName email profileImage isActive')
      .sort({ createdAt: 1 });

    const userIds = members.map(m => m.user?._id).filter(Boolean);
    const profiles = await EmployeeProfile.find({ user: { $in: userIds } })
      .populate('reportingManager', 'firstName lastName');

    const profileMap = {};
    profiles.forEach(p => { profileMap[p.user.toString()] = p; });

    // Active task counts
    const activeCounts = await WorkItem.aggregate([
      { $match: { project: new (require('mongoose').Types.ObjectId)(req.params.id), assignee: { $in: userIds }, status: { $nin: ['resolved', 'closed'] } } },
      { $group: { _id: '$assignee', count: { $sum: 1 } } },
    ]);
    const activeMap = {};
    activeCounts.forEach(a => { activeMap[a._id.toString()] = a.count; });

    let assignees = members
      .filter(m => m.user)
      .map(m => {
        const uid = m.user._id.toString();
        const profile = profileMap[uid];
        return {
          _id: uid,
          firstName: m.user.firstName,
          lastName: m.user.lastName,
          email: m.user.email,
          profileImage: m.user.profileImage,
          role: m.role,
          designation: profile?.designation || '',
          department: profile?.department || '',
          team: profile?.team || '',
          activeTasks: activeMap[uid] || 0,
        };
      });

    if (search) {
      const q = search.toLowerCase();
      assignees = assignees.filter(a =>
        `${a.firstName} ${a.lastName}`.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.designation.toLowerCase().includes(q) ||
        a.team.toLowerCase().includes(q)
      );
    }

    res.json({ assignees });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch assignees' });
  }
};

module.exports = {
  listProjects, getProject, createProject, updateProject, deleteProject,
  getProjectStats, getMembers, addMember, updateMember, removeMember,
  checkProjectAccess, getAssignees,
};
