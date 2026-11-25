const WorkLog = require('../../models/tasks/WorkLog');
const WorkItem = require('../../models/tasks/WorkItem');
const Timesheet = require('../../models/tasks/Timesheet');
const WorkItemActivity = require('../../models/tasks/WorkItemActivity');

const safeId = (user) => user._id === 'admin' ? null : user._id;

function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getWeekKey(date) {
  const d = getWeekStart(date);
  // ISO week number calculation
  const jan4 = new Date(d.getFullYear(), 0, 4); // Jan 4 is always in week 1
  const startOfWeek1 = getWeekStart(jan4);
  const weekNum = Math.round((d - startOfWeek1) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

// ── Work Logs ─────────────────────────────────────────────────────────────────
const createWorkLog = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (!uid) return res.status(400).json({ error: 'Admin cannot log work' });

    const { workItemId, projectId, workDate, hours, minutes = 0, description, category, notes } = req.body;
    if (!workItemId || !projectId) return res.status(400).json({ error: 'workItemId and projectId are required' });
    if (hours == null || hours < 0) return res.status(400).json({ error: 'Valid hours required' });

    const totalMinutes = Math.round(Number(hours) * 60 + Number(minutes));
    if (totalMinutes <= 0) return res.status(400).json({ error: 'Time logged must be greater than 0' });

    const date = workDate ? new Date(workDate) : new Date();
    const weekKey = getWeekKey(date);

    const log = await WorkLog.create({
      user: uid,
      workItem: workItemId,
      project: projectId,
      workDate: date,
      hours: Number(hours),
      minutes: Number(minutes),
      totalMinutes,
      description: description || '',
      category: category || 'development',
      notes: notes || '',
      timesheetWeek: weekKey,
    });

    // Log activity on work item
    await WorkItemActivity.create({
      workItem: workItemId,
      project: projectId,
      actor: uid,
      action: `logged ${hours}h ${minutes > 0 ? minutes + 'm' : ''} of work`,
    }).catch(() => {});

    const populated = await WorkLog.findById(log._id)
      .populate('user', 'firstName lastName email profileImage')
      .populate('workItem', 'itemId title')
      .populate('project', 'name key');

    res.status(201).json({ log: populated });
  } catch (err) {
    console.error('[createWorkLog]', err);
    res.status(500).json({ error: err.message || 'Failed to create work log' });
  }
};

const listWorkLogs = async (req, res) => {
  try {
    const { workItemId, projectId, userId, startDate, endDate, category, page = 1, limit = 50 } = req.query;
    const filter = {};

    if (workItemId) filter.workItem = workItemId;
    if (projectId) filter.project = projectId;
    if (userId) filter.user = userId;
    else {
      // Non-admins can only see their own logs unless they have manager role
      const uid = safeId(req.user);
      if (uid && req.user.role !== 'super_admin') filter.user = uid;
    }
    if (startDate || endDate) {
      filter.workDate = {};
      if (startDate) filter.workDate.$gte = new Date(startDate);
      if (endDate) filter.workDate.$lte = new Date(endDate);
    }
    if (category) filter.category = category;

    const skip = (Number(page) - 1) * Number(limit);
    const [logs, total] = await Promise.all([
      WorkLog.find(filter)
        .populate('user', 'firstName lastName email profileImage')
        .populate('workItem', 'itemId title type')
        .populate('project', 'name key color')
        .sort({ workDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      WorkLog.countDocuments(filter),
    ]);

    res.json({ logs, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch work logs' });
  }
};

const updateWorkLog = async (req, res) => {
  try {
    const uid = safeId(req.user);
    const log = await WorkLog.findById(req.params.logId);
    if (!log) return res.status(404).json({ error: 'Work log not found' });
    if (uid && log.user?.toString() !== uid.toString() && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Cannot edit another user\'s work log' });
    }

    const { hours, minutes, description, category, notes, workDate } = req.body;
    if (hours !== undefined) log.hours = Number(hours);
    if (minutes !== undefined) log.minutes = Number(minutes);
    if (description !== undefined) log.description = description;
    if (category !== undefined) log.category = category;
    if (notes !== undefined) log.notes = notes;
    if (workDate !== undefined) { log.workDate = new Date(workDate); log.timesheetWeek = getWeekKey(log.workDate); }
    log.totalMinutes = Math.round(log.hours * 60 + log.minutes);
    await log.save();

    const populated = await WorkLog.findById(log._id)
      .populate('user', 'firstName lastName email profileImage')
      .populate('workItem', 'itemId title')
      .populate('project', 'name key');
    res.json({ log: populated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update work log' });
  }
};

const deleteWorkLog = async (req, res) => {
  try {
    const uid = safeId(req.user);
    const log = await WorkLog.findById(req.params.logId);
    if (!log) return res.status(404).json({ error: 'Work log not found' });
    if (uid && log.user?.toString() !== uid.toString() && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Cannot delete another user\'s work log' });
    }
    await WorkLog.deleteOne({ _id: log._id });
    res.json({ message: 'Work log deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete work log' });
  }
};

// ── Timesheets ────────────────────────────────────────────────────────────────
const getMyTimesheet = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (!uid) return res.json({ timesheet: null, logs: [] });

    const { weekKey } = req.query;
    const targetWeekKey = weekKey || getWeekKey(new Date());
    const weekStart = getWeekStartFromKey(targetWeekKey);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    let timesheet = await Timesheet.findOne({ user: uid, weekKey: targetWeekKey });
    const logs = await WorkLog.find({ user: uid, workDate: { $gte: weekStart, $lt: weekEnd } })
      .populate('workItem', 'itemId title type')
      .populate('project', 'name key color')
      .sort({ workDate: 1 });

    const totalMinutes = logs.reduce((s, l) => s + l.totalMinutes, 0);

    if (!timesheet) {
      timesheet = { user: uid, weekKey: targetWeekKey, weekStart, weekEnd, status: 'draft', totalMinutes };
    } else {
      timesheet = timesheet.toObject();
      timesheet.totalMinutes = totalMinutes;
    }

    res.json({ timesheet, logs, totalMinutes, weekKey: targetWeekKey });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch timesheet' });
  }
};

const submitTimesheet = async (req, res) => {
  try {
    const uid = safeId(req.user);
    if (!uid) return res.status(400).json({ error: 'Admin cannot submit timesheets' });

    const { weekKey } = req.body;
    const targetWeekKey = weekKey || getWeekKey(new Date());
    const weekStart = getWeekStartFromKey(targetWeekKey);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const logs = await WorkLog.find({ user: uid, workDate: { $gte: weekStart, $lt: weekEnd } });
    const totalMinutes = logs.reduce((s, l) => s + l.totalMinutes, 0);

    const timesheet = await Timesheet.findOneAndUpdate(
      { user: uid, weekKey: targetWeekKey },
      { user: uid, weekKey: targetWeekKey, weekStart, weekEnd, status: 'submitted', totalMinutes, submittedAt: new Date() },
      { upsert: true, new: true }
    );

    res.json({ timesheet });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit timesheet' });
  }
};

const reviewTimesheet = async (req, res) => {
  try {
    const { timesheetId } = req.params;
    const { action, comment } = req.body; // action: 'approve' | 'reject' | 'request_changes'
    const reviewerId = safeId(req.user);

    const timesheet = await Timesheet.findById(timesheetId);
    if (!timesheet) return res.status(404).json({ error: 'Timesheet not found' });

    const statusMap = { approve: 'approved', reject: 'rejected', request_changes: 'changes_requested' };
    if (!statusMap[action]) return res.status(400).json({ error: 'Invalid action' });

    timesheet.status = statusMap[action];
    timesheet.reviewedBy = reviewerId;
    timesheet.reviewedAt = new Date();
    timesheet.reviewComment = comment || '';
    await timesheet.save();

    const populated = await Timesheet.findById(timesheet._id)
      .populate('user', 'firstName lastName email profileImage')
      .populate('reviewedBy', 'firstName lastName');
    res.json({ timesheet: populated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to review timesheet' });
  }
};

const listTimesheets = async (req, res) => {
  try {
    const { userId, status, weekKey, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (userId) filter.user = userId;
    if (status) filter.status = status;
    if (weekKey) filter.weekKey = weekKey;

    const skip = (Number(page) - 1) * Number(limit);
    const [timesheets, total] = await Promise.all([
      Timesheet.find(filter)
        .populate('user', 'firstName lastName email profileImage')
        .populate('reviewedBy', 'firstName lastName')
        .sort({ weekStart: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Timesheet.countDocuments(filter),
    ]);

    res.json({ timesheets, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch timesheets' });
  }
};

function getWeekStartFromKey(weekKey) {
  const [yearStr, weekStr] = weekKey.split('-W');
  const year = Number(yearStr);
  const week = Number(weekStr);
  // Jan 4 is always in ISO week 1
  const jan4 = new Date(year, 0, 4);
  const startOfWeek1 = new Date(jan4);
  const day = jan4.getDay();
  const diff = jan4.getDate() - day + (day === 0 ? -6 : 1);
  startOfWeek1.setDate(diff);
  startOfWeek1.setHours(0, 0, 0, 0);
  const weekStart = new Date(startOfWeek1);
  weekStart.setDate(startOfWeek1.getDate() + (week - 1) * 7);
  return weekStart;
}

module.exports = {
  createWorkLog, listWorkLogs, updateWorkLog, deleteWorkLog,
  getMyTimesheet, submitTimesheet, reviewTimesheet, listTimesheets,
};
