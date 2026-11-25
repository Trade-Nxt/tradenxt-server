const User = require('../../models/User');
const EmployeeProfile = require('../../models/tasks/EmployeeProfile');
const WorkItem = require('../../models/tasks/WorkItem');
const WorkLog = require('../../models/tasks/WorkLog');
const TaskProjectMember = require('../../models/tasks/ProjectMember');

const USER_FIELDS = 'firstName lastName email profileImage';

const safeId = (user) => user._id === 'admin' ? null : user._id;

// Get or create employee profile for a user
async function ensureProfile(userId) {
  let profile = await EmployeeProfile.findOne({ user: userId });
  if (!profile) {
    profile = await EmployeeProfile.create({ user: userId });
  }
  return profile;
}

// List all employees with their profiles
const listEmployees = async (req, res) => {
  try {
    const { search, department, team, role, page = 1, limit = 50 } = req.query;

    // Get all real users (not vendors)
    const userFilter = { isActive: true };
    if (search) {
      userFilter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(userFilter)
      .select('firstName lastName email profileImage role userType isActive createdAt')
      .sort({ firstName: 1 })
      .limit(200);

    // Get all profiles
    const userIds = users.map(u => u._id);
    const profiles = await EmployeeProfile.find({ user: { $in: userIds } })
      .populate('reportingManager', USER_FIELDS);

    const profileMap = {};
    profiles.forEach(p => { profileMap[p.user.toString()] = p; });

    // Merge and filter
    let employees = users.map(u => {
      const profile = profileMap[u._id.toString()] || {};
      return {
        _id: u._id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        profileImage: u.profileImage,
        role: u.role,
        userType: u.userType,
        isActive: u.isActive,
        createdAt: u.createdAt,
        employeeId: profile.employeeId || null,
        designation: profile.designation || '',
        department: profile.department || '',
        team: profile.team || '',
        reportingManager: profile.reportingManager || null,
        tasksRole: profile.tasksRole || 'member',
        joiningDate: profile.joiningDate || null,
        profileId: profile._id || null,
      };
    });

    if (department) employees = employees.filter(e => e.department === department);
    if (team) employees = employees.filter(e => e.team === team);
    if (role) employees = employees.filter(e => e.tasksRole === role);

    const total = employees.length;
    const skip = (Number(page) - 1) * Number(limit);
    const paginated = employees.slice(skip, skip + Number(limit));

    // Get task stats for each employee
    const enriched = await Promise.all(paginated.map(async (emp) => {
      const [assigned, completed, inProgress, overdue] = await Promise.all([
        WorkItem.countDocuments({ assignee: emp._id }),
        WorkItem.countDocuments({ assignee: emp._id, status: { $in: ['resolved', 'closed'] } }),
        WorkItem.countDocuments({ assignee: emp._id, status: 'active' }),
        WorkItem.countDocuments({
          assignee: emp._id,
          dueDate: { $lt: new Date() },
          status: { $nin: ['resolved', 'closed'] },
        }),
      ]);

      // Hours this week
      const weekStart = getWeekStart(new Date());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      const weekLogs = await WorkLog.aggregate([
        { $match: { user: emp._id, workDate: { $gte: weekStart, $lt: weekEnd } } },
        { $group: { _id: null, total: { $sum: '$totalMinutes' } } },
      ]);
      const weekMinutes = weekLogs[0]?.total || 0;

      return { ...emp, assigned, completed, inProgress, overdue, weekHours: Math.round(weekMinutes / 60 * 10) / 10 };
    }));

    // Get unique departments and teams for filters
    const departments = [...new Set(employees.map(e => e.department).filter(Boolean))];
    const teams = [...new Set(employees.map(e => e.team).filter(Boolean))];

    res.json({ employees: enriched, total, page: Number(page), pages: Math.ceil(total / Number(limit)), departments, teams });
  } catch (err) {
    console.error('[listEmployees]', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
};

const getEmployee = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('firstName lastName email profileImage role userType isActive createdAt');
    if (!user) return res.status(404).json({ error: 'User not found' });

    const profile = await EmployeeProfile.findOne({ user: user._id })
      .populate('reportingManager', USER_FIELDS);

    const [assigned, completed, inProgress, overdue, totalLogs] = await Promise.all([
      WorkItem.countDocuments({ assignee: user._id }),
      WorkItem.countDocuments({ assignee: user._id, status: { $in: ['resolved', 'closed'] } }),
      WorkItem.countDocuments({ assignee: user._id, status: 'active' }),
      WorkItem.countDocuments({ assignee: user._id, dueDate: { $lt: new Date() }, status: { $nin: ['resolved', 'closed'] } }),
      WorkLog.aggregate([{ $match: { user: user._id } }, { $group: { _id: null, total: { $sum: '$totalMinutes' } } }]),
    ]);

    const projects = await TaskProjectMember.find({ user: user._id })
      .populate('project', 'name key color status');

    res.json({
      employee: {
        ...user.toObject(),
        profile: profile || {},
        stats: { assigned, completed, inProgress, overdue, totalHours: Math.round((totalLogs[0]?.total || 0) / 60 * 10) / 10 },
        projects: projects.map(m => m.project),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
};

const updateEmployeeProfile = async (req, res) => {
  try {
    const { designation, department, team, reportingManager, tasksRole, employeeId, joiningDate, bio } = req.body;
    const userId = req.params.userId;

    let profile = await EmployeeProfile.findOne({ user: userId });
    if (!profile) profile = new EmployeeProfile({ user: userId });

    if (designation !== undefined) profile.designation = designation;
    if (department !== undefined) profile.department = department;
    if (team !== undefined) profile.team = team;
    if (reportingManager !== undefined) profile.reportingManager = reportingManager || null;
    if (tasksRole !== undefined) profile.tasksRole = tasksRole;
    if (employeeId !== undefined) profile.employeeId = employeeId;
    if (joiningDate !== undefined) profile.joiningDate = joiningDate || null;
    if (bio !== undefined) profile.bio = bio;

    await profile.save();
    const populated = await EmployeeProfile.findById(profile._id).populate('reportingManager', USER_FIELDS);
    res.json({ profile: populated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

const getOrgStats = async (req, res) => {
  try {
    const [totalUsers, totalProjects, totalItems, completedItems, activeItems, overdueItems, openBugs] = await Promise.all([
      User.countDocuments({ isActive: true }),
      require('../../models/tasks/Project').countDocuments({ status: 'active' }),
      WorkItem.countDocuments({}),
      WorkItem.countDocuments({ status: { $in: ['resolved', 'closed'] } }),
      WorkItem.countDocuments({ status: 'active' }),
      WorkItem.countDocuments({ dueDate: { $lt: new Date() }, status: { $nin: ['resolved', 'closed'] } }),
      WorkItem.countDocuments({ type: 'bug', status: { $nin: ['resolved', 'closed'] } }),
    ]);

    const weekStart = getWeekStart(new Date());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const [weekLogs, totalLogs, activeSprints] = await Promise.all([
      WorkLog.aggregate([{ $match: { workDate: { $gte: weekStart, $lt: weekEnd } } }, { $group: { _id: null, total: { $sum: '$totalMinutes' } } }]),
      WorkLog.aggregate([{ $group: { _id: null, total: { $sum: '$totalMinutes' } } }]),
      require('../../models/tasks/Sprint').countDocuments({ status: 'active' }),
    ]);

    res.json({
      stats: {
        totalUsers,
        totalProjects,
        totalItems,
        completedItems,
        activeItems,
        pendingItems: totalItems - completedItems - activeItems,
        overdueItems,
        openBugs,
        activeSprints,
        weekHours: Math.round((weekLogs[0]?.total || 0) / 60 * 10) / 10,
        totalHours: Math.round((totalLogs[0]?.total || 0) / 60 * 10) / 10,
        completionRate: totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch org stats' });
  }
};

function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

module.exports = { listEmployees, getEmployee, updateEmployeeProfile, getOrgStats };
