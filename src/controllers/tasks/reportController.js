const WorkItem = require('../../models/tasks/WorkItem');
const TaskSprint = require('../../models/tasks/Sprint');
const { checkProjectAccess } = require('./projectController');
// Uses native Date — no extra dependency needed

const getBurndown = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { sprintId } = req.query;
    if (!sprintId) return res.status(400).json({ error: 'sprintId is required' });

    const sprint = await TaskSprint.findOne({ _id: sprintId, project: req.params.projectId });
    if (!sprint) return res.status(404).json({ error: 'Sprint not found' });

    const items = await WorkItem.find({ project: req.params.projectId, sprint: sprintId });
    const totalPoints = items.reduce((s, i) => s + (i.storyPoints || 0), 0);

    if (!sprint.startDate || !sprint.endDate) {
      return res.json({ burndown: [] });
    }

    const start = new Date(sprint.startDate);
    const end = new Date(sprint.endDate) > new Date() ? new Date() : new Date(sprint.endDate);

    // Build array of days between start and end
    const days = [];
    const cur = new Date(start);
    cur.setHours(0, 0, 0, 0);
    const endDay = new Date(end);
    endDay.setHours(23, 59, 59, 999);
    while (cur <= endDay) { days.push(new Date(cur)); cur.setDate(cur.getDate() + 1); }
    const totalDays = days.length - 1;

    const fmt = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    const burndown = days.map((day, idx) => {
      const dayEnd = new Date(day); dayEnd.setHours(23, 59, 59, 999);
      const completedByDay = items
        .filter(i => i.completedAt && new Date(i.completedAt) <= dayEnd)
        .reduce((s, i) => s + (i.storyPoints || 0), 0);
      const remaining = Math.max(0, totalPoints - completedByDay);
      const ideal = totalDays > 0 ? Math.round(totalPoints * (1 - idx / totalDays)) : 0;
      return { date: fmt(day), remaining, ideal };
    });

    res.json({ burndown, totalPoints, sprint: { name: sprint.name, startDate: sprint.startDate, endDate: sprint.endDate } });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to generate burndown' });
  }
};

const getVelocity = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const sprints = await TaskSprint.find({ project: req.params.projectId, status: 'completed' }).sort({ completedAt: 1 }).limit(10);

    const velocity = await Promise.all(sprints.map(async s => {
      const items = await WorkItem.find({ project: req.params.projectId, sprint: s._id });
      const committed = items.reduce((sum, i) => sum + (i.storyPoints || 0), 0);
      const completed = items.filter(i => ['resolved', 'closed'].includes(i.status)).reduce((sum, i) => sum + (i.storyPoints || 0), 0);
      return { sprint: s.name, committed, completed };
    }));

    res.json({ velocity });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to generate velocity' });
  }
};

const getWorkload = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { sprintId } = req.query;

    const filter = { project: req.params.projectId, assignee: { $ne: null } };
    if (sprintId) filter.sprint = sprintId;

    const items = await WorkItem.find(filter).populate('assignee', 'firstName lastName email profileImage');

    const byUser = {};
    items.forEach(item => {
      if (!item.assignee) return;
      const uid = item.assignee._id.toString();
      if (!byUser[uid]) byUser[uid] = { userId: uid, name: `${item.assignee.firstName} ${item.assignee.lastName}`, assigned: 0, completed: 0, points: 0 };
      byUser[uid].assigned++;
      byUser[uid].points += item.storyPoints || 0;
      if (['resolved', 'closed'].includes(item.status)) byUser[uid].completed++;
    });

    const workload = Object.values(byUser).sort((a, b) => b.assigned - a.assigned);
    res.json({ workload });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to generate workload' });
  }
};

module.exports = { getBurndown, getVelocity, getWorkload };
