const mongoose = require('mongoose');
const WorkItem = require('../../models/tasks/WorkItem');
const WorkLog = require('../../models/tasks/WorkLog');
const TaskProject = require('../../models/tasks/Project');
const TaskSprint = require('../../models/tasks/Sprint');
const User = require('../../models/User');

// Safe ObjectId conversion — returns null if invalid
function toObjectId(id) {
  if (!id) return null;
  try { return new mongoose.Types.ObjectId(id); } catch { return null; }
}

// ── Org-level analytics ───────────────────────────────────────────────────────
const getOrgAnalytics = async (req, res) => {
  try {
    const { startDate, endDate, projectId } = req.query;
    const dateFilter = buildDateFilter(startDate, endDate);

    const itemFilter = {};
    if (projectId) {
      const oid = toObjectId(projectId);
      if (oid) itemFilter.project = oid;
    }

    const itemDateFilter = { ...itemFilter };
    if (dateFilter) itemDateFilter.createdAt = dateFilter;

    const [
      totalCreated, totalCompleted, totalActive, totalOverdue,
      bugsCreated, bugsResolved,
      tasksByStatus, tasksByPriority, tasksByType,
    ] = await Promise.all([
      WorkItem.countDocuments(itemDateFilter),
      WorkItem.countDocuments({ ...itemFilter, status: { $in: ['resolved', 'closed'] }, ...(dateFilter ? { completedAt: dateFilter } : {}) }),
      WorkItem.countDocuments({ ...itemFilter, status: 'active' }),
      WorkItem.countDocuments({ ...itemFilter, dueDate: { $lt: new Date() }, status: { $nin: ['resolved', 'closed'] } }),
      WorkItem.countDocuments({ ...itemDateFilter, type: 'bug' }),
      WorkItem.countDocuments({ ...itemFilter, type: 'bug', status: { $in: ['resolved', 'closed'] } }),
      WorkItem.aggregate([{ $match: itemFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      WorkItem.aggregate([{ $match: itemFilter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
      WorkItem.aggregate([{ $match: itemFilter }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    ]);

    const completionTrend = await getCompletionTrend(itemFilter, 30);

    const logFilter = {};
    if (projectId) { const oid = toObjectId(projectId); if (oid) logFilter.project = oid; }
    if (dateFilter) logFilter.workDate = dateFilter;

    const hoursByCategory = await WorkLog.aggregate([
      { $match: logFilter },
      { $group: { _id: '$category', totalMinutes: { $sum: '$totalMinutes' } } },
    ]);

    res.json({
      summary: {
        totalCreated, totalCompleted, totalActive,
        totalPending: totalCreated - totalCompleted - totalActive,
        totalOverdue, bugsCreated, bugsResolved,
      },
      tasksByStatus: tasksByStatus.map(s => ({ status: s._id, count: s.count })),
      tasksByPriority: tasksByPriority.map(p => ({ priority: p._id, count: p.count })),
      tasksByType: tasksByType.map(t => ({ type: t._id, count: t.count })),
      completionTrend,
      hoursByCategory: hoursByCategory.map(h => ({
        category: h._id,
        hours: Math.round(h.totalMinutes / 60 * 10) / 10,
      })),
    });
  } catch (err) {
    console.error('[getOrgAnalytics]', err);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
};

// ── Team workload analytics ───────────────────────────────────────────────────
const getTeamAnalytics = async (req, res) => {
  try {
    const { projectId, startDate, endDate } = req.query;

    const itemFilter = {};
    if (projectId) { const oid = toObjectId(projectId); if (oid) itemFilter.project = oid; }

    const logFilter = {};
    if (projectId) { const oid = toObjectId(projectId); if (oid) logFilter.project = oid; }
    if (startDate || endDate) logFilter.workDate = buildDateFilter(startDate, endDate);

    const workload = await WorkItem.aggregate([
      { $match: itemFilter },
      {
        $group: {
          _id: '$assignee',
          assigned: { $sum: 1 },
          completed: { $sum: { $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0] } },
          inProgress: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          overdue: {
            $sum: {
              $cond: [
                { $and: [
                  { $lt: ['$dueDate', new Date()] },
                  { $not: { $in: ['$status', ['resolved', 'closed']] } },
                  { $ne: ['$dueDate', null] },
                ]},
                1, 0,
              ],
            },
          },
          storyPoints: { $sum: { $ifNull: ['$storyPoints', 0] } },
        },
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      { $sort: { assigned: -1 } },
      { $limit: 25 },
    ]);

    const weekStart = getWeekStart(new Date());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const enriched = await Promise.all(workload.map(async (w) => {
      if (!w._id) return null;
      const [weekLogs, totalLogs] = await Promise.all([
        WorkLog.aggregate([
          { $match: { user: w._id, workDate: { $gte: weekStart, $lt: weekEnd } } },
          { $group: { _id: null, total: { $sum: '$totalMinutes' } } },
        ]),
        WorkLog.aggregate([
          { $match: { user: w._id, ...logFilter } },
          { $group: { _id: null, total: { $sum: '$totalMinutes' } } },
        ]),
      ]);
      return {
        userId: w._id,
        name: w.user ? `${w.user.firstName} ${w.user.lastName}` : 'Unassigned',
        email: w.user?.email,
        profileImage: w.user?.profileImage,
        assigned: w.assigned,
        completed: w.completed,
        inProgress: w.inProgress,
        overdue: w.overdue,
        storyPoints: w.storyPoints,
        weekHours: Math.round((weekLogs[0]?.total || 0) / 60 * 10) / 10,
        totalHours: Math.round((totalLogs[0]?.total || 0) / 60 * 10) / 10,
      };
    }));

    res.json({ workload: enriched.filter(Boolean) });
  } catch (err) {
    console.error('[getTeamAnalytics]', err);
    res.status(500).json({ error: 'Failed to fetch team analytics' });
  }
};

// ── Time analytics ────────────────────────────────────────────────────────────
const getTimeAnalytics = async (req, res) => {
  try {
    const { projectId, userId, startDate, endDate } = req.query;
    const filter = {};
    if (projectId) { const oid = toObjectId(projectId); if (oid) filter.project = oid; }
    if (userId) { const oid = toObjectId(userId); if (oid) filter.user = oid; }
    if (startDate || endDate) filter.workDate = buildDateFilter(startDate, endDate);

    const [byProject, byUser, byCategory, dailyTrend, weeklyTrend] = await Promise.all([
      WorkLog.aggregate([
        { $match: filter },
        { $group: { _id: '$project', totalMinutes: { $sum: '$totalMinutes' } } },
        { $lookup: { from: 'taskprojects', localField: '_id', foreignField: '_id', as: 'project' } },
        { $unwind: { path: '$project', preserveNullAndEmptyArrays: true } },
        { $sort: { totalMinutes: -1 } },
        { $limit: 10 },
      ]),
      WorkLog.aggregate([
        { $match: filter },
        { $group: { _id: '$user', totalMinutes: { $sum: '$totalMinutes' } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
        { $sort: { totalMinutes: -1 } },
        { $limit: 15 },
      ]),
      WorkLog.aggregate([
        { $match: filter },
        { $group: { _id: '$category', totalMinutes: { $sum: '$totalMinutes' } } },
        { $sort: { totalMinutes: -1 } },
      ]),
      getDailyTrend(filter, 14),
      getWeeklyTrend(filter, 8),
    ]);

    res.json({
      byProject: byProject.map(p => ({
        projectId: p._id,
        name: p.project?.name || 'Unknown',
        key: p.project?.key,
        hours: Math.round(p.totalMinutes / 60 * 10) / 10,
      })),
      byUser: byUser.map(u => ({
        userId: u._id,
        name: u.user ? `${u.user.firstName} ${u.user.lastName}` : 'Unknown',
        hours: Math.round(u.totalMinutes / 60 * 10) / 10,
      })),
      byCategory: byCategory.map(c => ({
        category: c._id,
        hours: Math.round(c.totalMinutes / 60 * 10) / 10,
      })),
      dailyTrend,
      weeklyTrend,
    });
  } catch (err) {
    console.error('[getTimeAnalytics]', err);
    res.status(500).json({ error: 'Failed to fetch time analytics' });
  }
};

// ── Employee analytics ────────────────────────────────────────────────────────
const getEmployeeAnalytics = async (req, res) => {
  try {
    const { userId } = req.params;
    const { startDate, endDate } = req.query;
    const uid = toObjectId(userId);
    if (!uid) return res.status(400).json({ error: 'Invalid userId' });

    const itemFilter = { assignee: uid };
    const logFilter = { user: uid };
    if (startDate || endDate) logFilter.workDate = buildDateFilter(startDate, endDate);

    const [
      assigned, completed, inProgress, overdue,
      tasksByStatus, tasksByPriority,
      logsByCategory, logsByProject, weeklyHours, totalLogs,
    ] = await Promise.all([
      WorkItem.countDocuments(itemFilter),
      WorkItem.countDocuments({ ...itemFilter, status: { $in: ['resolved', 'closed'] } }),
      WorkItem.countDocuments({ ...itemFilter, status: 'active' }),
      WorkItem.countDocuments({ ...itemFilter, dueDate: { $lt: new Date() }, status: { $nin: ['resolved', 'closed'] } }),
      WorkItem.aggregate([{ $match: itemFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      WorkItem.aggregate([{ $match: itemFilter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
      WorkLog.aggregate([{ $match: logFilter }, { $group: { _id: '$category', totalMinutes: { $sum: '$totalMinutes' } } }]),
      WorkLog.aggregate([
        { $match: logFilter },
        { $group: { _id: '$project', totalMinutes: { $sum: '$totalMinutes' } } },
        { $lookup: { from: 'taskprojects', localField: '_id', foreignField: '_id', as: 'project' } },
        { $unwind: { path: '$project', preserveNullAndEmptyArrays: true } },
      ]),
      getWeeklyTrend(logFilter, 8),
      WorkLog.aggregate([{ $match: logFilter }, { $group: { _id: null, total: { $sum: '$totalMinutes' } } }]),
    ]);

    res.json({
      stats: {
        assigned, completed, inProgress, overdue,
        totalHours: Math.round((totalLogs[0]?.total || 0) / 60 * 10) / 10,
      },
      tasksByStatus: tasksByStatus.map(s => ({ status: s._id, count: s.count })),
      tasksByPriority: tasksByPriority.map(p => ({ priority: p._id, count: p.count })),
      logsByCategory: logsByCategory.map(c => ({ category: c._id, hours: Math.round(c.totalMinutes / 60 * 10) / 10 })),
      logsByProject: logsByProject.map(p => ({
        projectId: p._id,
        name: p.project?.name || 'Unknown',
        hours: Math.round(p.totalMinutes / 60 * 10) / 10,
      })),
      weeklyHours,
    });
  } catch (err) {
    console.error('[getEmployeeAnalytics]', err);
    res.status(500).json({ error: 'Failed to fetch employee analytics' });
  }
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function buildDateFilter(startDate, endDate) {
  if (!startDate && !endDate) return null;
  const filter = {};
  if (startDate) filter.$gte = new Date(startDate);
  if (endDate) { const d = new Date(endDate); d.setHours(23, 59, 59, 999); filter.$lte = d; }
  return filter;
}

function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

async function getCompletionTrend(filter, days) {
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    const count = await WorkItem.countDocuments({
      ...filter,
      completedAt: { $gte: date, $lt: nextDate },
    });
    result.push({ date: date.toISOString().slice(0, 10), completed: count });
  }
  return result;
}

async function getDailyTrend(filter, days) {
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    const logs = await WorkLog.aggregate([
      { $match: { ...filter, workDate: { $gte: date, $lt: nextDate } } },
      { $group: { _id: null, total: { $sum: '$totalMinutes' } } },
    ]);
    result.push({
      date: date.toISOString().slice(0, 10),
      hours: Math.round((logs[0]?.total || 0) / 60 * 10) / 10,
    });
  }
  return result;
}

async function getWeeklyTrend(filter, weeks) {
  const result = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = getWeekStart(new Date());
    weekStart.setDate(weekStart.getDate() - i * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const logs = await WorkLog.aggregate([
      { $match: { ...filter, workDate: { $gte: weekStart, $lt: weekEnd } } },
      { $group: { _id: null, total: { $sum: '$totalMinutes' } } },
    ]);
    result.push({
      week: weekStart.toISOString().slice(0, 10),
      hours: Math.round((logs[0]?.total || 0) / 60 * 10) / 10,
    });
  }
  return result;
}

module.exports = { getOrgAnalytics, getTeamAnalytics, getTimeAnalytics, getEmployeeAnalytics };
