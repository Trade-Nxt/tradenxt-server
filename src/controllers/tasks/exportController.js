const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const WorkItem = require('../../models/tasks/WorkItem');
const WorkLog = require('../../models/tasks/WorkLog');
const Timesheet = require('../../models/tasks/Timesheet');
const TaskSprint = require('../../models/tasks/Sprint');
const TaskProject = require('../../models/tasks/Project');
const { checkProjectAccess } = require('./projectController');

const USER_FIELDS = 'firstName lastName email';

function fmtDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function styleHeader(ws, row, cols) {
  const headerRow = ws.getRow(row);
  headerRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6366F1' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF4F46E5' } } };
  });
  headerRow.height = 22;
  ws.views = [{ state: 'frozen', ySplit: row }];
  cols.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

function userName(u) {
  if (!u) return '';
  return `${u.firstName || ''} ${u.lastName || ''}`.trim();
}

// ── Export work items as Excel ────────────────────────────────────────────────
const exportWorkItemsExcel = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status, priority, type, sprint, sprintId, search } = req.query;

    const project = await TaskProject.findById(req.params.projectId).select('name key');
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const filter = { project: req.params.projectId };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (type) filter.type = type;
    if (sprintId) filter.sprint = sprintId;
    else if (sprint === 'none') filter.sprint = null;
    if (search) filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { itemId: { $regex: search, $options: 'i' } },
    ];

    const items = await WorkItem.find(filter)
      .populate('assignee', USER_FIELDS)
      .populate('reporter', USER_FIELDS)
      .populate('sprint', 'name')
      .sort({ order: 1, createdAt: -1 })
      .limit(5000);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'TradeNXT Tasks';
    wb.created = new Date();

    const ws = wb.addWorksheet('Work Items');
    ws.columns = [
      { header: 'ID', key: 'itemId' },
      { header: 'Title', key: 'title' },
      { header: 'Type', key: 'type' },
      { header: 'Status', key: 'status' },
      { header: 'Priority', key: 'priority' },
      { header: 'Assignee', key: 'assignee' },
      { header: 'Sprint', key: 'sprint' },
      { header: 'Story Points', key: 'storyPoints' },
      { header: 'Estimate (h)', key: 'estimate' },
      { header: 'Logged (h)', key: 'logged' },
      { header: 'Due Date', key: 'dueDate' },
      { header: 'Created', key: 'createdAt' },
      { header: 'Tags', key: 'tags' },
    ];

    styleHeader(ws, 1, [12, 45, 14, 14, 12, 22, 18, 12, 12, 12, 14, 14, 20]);

    const itemIds = items.map(i => i._id);
    const logAgg = await WorkLog.aggregate([
      { $match: { workItem: { $in: itemIds } } },
      { $group: { _id: '$workItem', total: { $sum: '$totalMinutes' } } },
    ]);
    const logMap = {};
    logAgg.forEach(l => { logMap[l._id.toString()] = l.total; });

    items.forEach(item => {
      const row = ws.addRow({
        itemId: item.itemId,
        title: item.title,
        type: item.type,
        status: item.status,
        priority: item.priority,
        assignee: userName(item.assignee),
        sprint: item.sprint ? item.sprint.name : 'Backlog',
        storyPoints: item.storyPoints != null ? item.storyPoints : '',
        estimate: item.originalEstimate != null ? item.originalEstimate : '',
        logged: logMap[item._id.toString()] ? Math.round(logMap[item._id.toString()] / 60 * 10) / 10 : 0,
        dueDate: fmtDate(item.dueDate),
        createdAt: fmtDate(item.createdAt),
        tags: item.tags ? item.tags.join(', ') : '',
      });
      row.height = 18;
      if (item.dueDate && new Date(item.dueDate) < new Date() && !['resolved', 'closed'].includes(item.status)) {
        row.getCell('dueDate').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        row.getCell('dueDate').font = { color: { argb: 'FFDC2626' }, bold: true };
      }
    });

    ws.addRow([]);
    const sumRow = ws.addRow(['', `Total: ${items.length} items`, '', '', '', '', '',
      items.reduce((s, i) => s + (i.storyPoints || 0), 0),
      items.reduce((s, i) => s + (i.originalEstimate || 0), 0),
      Math.round(items.reduce((s, i) => s + (logMap[i._id.toString()] || 0), 0) / 60 * 10) / 10,
    ]);
    sumRow.font = { bold: true };

    ws.autoFilter = { from: 'A1', to: 'M1' };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${project.key}-work-items-${Date.now()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[exportWorkItemsExcel]', err);
    res.status(500).json({ error: 'Export failed' });
  }
};

// ── Export timesheets as Excel ────────────────────────────────────────────────
const exportTimesheetsExcel = async (req, res) => {
  try {
    const { userId, status, weekKey, startDate, endDate } = req.query;
    const filter = {};
    if (userId) filter.user = userId;
    if (status) filter.status = status;
    if (weekKey) filter.weekKey = weekKey;
    if (startDate || endDate) {
      filter.weekStart = {};
      if (startDate) filter.weekStart.$gte = new Date(startDate);
      if (endDate) filter.weekStart.$lte = new Date(endDate);
    }

    const timesheets = await Timesheet.find(filter)
      .populate('user', USER_FIELDS)
      .populate('reviewedBy', USER_FIELDS)
      .sort({ weekStart: -1 })
      .limit(1000);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'TradeNXT Tasks';
    const ws = wb.addWorksheet('Timesheets');
    ws.columns = [
      { header: 'Employee', key: 'user' },
      { header: 'Email', key: 'email' },
      { header: 'Week', key: 'weekKey' },
      { header: 'Week Start', key: 'weekStart' },
      { header: 'Week End', key: 'weekEnd' },
      { header: 'Total Hours', key: 'hours' },
      { header: 'Status', key: 'status' },
      { header: 'Submitted', key: 'submittedAt' },
      { header: 'Reviewed By', key: 'reviewedBy' },
      { header: 'Review Date', key: 'reviewedAt' },
      { header: 'Comment', key: 'reviewComment' },
    ];
    styleHeader(ws, 1, [22, 28, 12, 14, 14, 12, 14, 16, 22, 16, 30]);

    timesheets.forEach(ts => {
      ws.addRow({
        user: userName(ts.user),
        email: ts.user ? ts.user.email : '',
        weekKey: ts.weekKey,
        weekStart: fmtDate(ts.weekStart),
        weekEnd: fmtDate(ts.weekEnd),
        hours: Math.round(ts.totalMinutes / 60 * 10) / 10,
        status: ts.status,
        submittedAt: fmtDate(ts.submittedAt),
        reviewedBy: userName(ts.reviewedBy),
        reviewedAt: fmtDate(ts.reviewedAt),
        reviewComment: ts.reviewComment || '',
      });
    });

    ws.autoFilter = { from: 'A1', to: 'K1' };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="timesheets-${Date.now()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[exportTimesheetsExcel]', err);
    res.status(500).json({ error: 'Export failed' });
  }
};

// ── Export work items as PDF ──────────────────────────────────────────────────
const exportWorkItemsPDF = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { status, priority, type } = req.query;

    const project = await TaskProject.findById(req.params.projectId).select('name key');
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const filter = { project: req.params.projectId };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (type) filter.type = type;

    const items = await WorkItem.find(filter)
      .populate('assignee', USER_FIELDS)
      .populate('sprint', 'name')
      .sort({ order: 1, createdAt: -1 })
      .limit(500);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${project.key}-work-items-${Date.now()}.pdf"`);

    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape', bufferPages: true });
    doc.pipe(res);

    doc.fontSize(18).font('Helvetica-Bold').text(`${project.name} — Work Items`, { align: 'center' });
    doc.fontSize(10).font('Helvetica').fillColor('#64748b')
      .text(`Generated: ${new Date().toLocaleDateString('en-IN')} · ${items.length} items`, { align: 'center' });
    doc.moveDown(1);

    const cols = [60, 200, 70, 70, 70, 100, 60, 70];
    const headers = ['ID', 'Title', 'Type', 'Status', 'Priority', 'Assignee', 'Points', 'Due Date'];
    const startX = 40;
    let y = doc.y;

    doc.rect(startX, y, cols.reduce((a, b) => a + b, 0), 20).fill('#6366f1');
    doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold');
    let x = startX;
    headers.forEach((h, i) => {
      doc.text(h, x + 3, y + 5, { width: cols[i] - 6, ellipsis: true });
      x += cols[i];
    });
    y += 20;

    doc.font('Helvetica').fontSize(8);
    items.forEach((item, idx) => {
      if (y > 520) {
        doc.addPage({ layout: 'landscape' });
        y = 40;
      }
      const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(startX, y, cols.reduce((a, b) => a + b, 0), 18).fill(bg);
      doc.fillColor('#1e293b');
      x = startX;
      const rowData = [
        item.itemId,
        item.title,
        item.type,
        item.status,
        item.priority,
        userName(item.assignee) || '—',
        item.storyPoints != null ? String(item.storyPoints) : '—',
        fmtDate(item.dueDate),
      ];
      rowData.forEach((cell, i) => {
        doc.text(cell, x + 3, y + 4, { width: cols[i] - 6, ellipsis: true });
        x += cols[i];
      });
      y += 18;
    });

    doc.moveDown(1);
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#374151')
      .text(`Total: ${items.length} items · Story Points: ${items.reduce((s, i) => s + (i.storyPoints || 0), 0)}`);

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.fontSize(8).fillColor('#94a3b8')
        .text(`Page ${i + 1} of ${range.count}`, 40, doc.page.height - 30, { align: 'center' });
    }

    doc.end();
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[exportWorkItemsPDF]', err);
    if (!res.headersSent) res.status(500).json({ error: 'PDF export failed' });
  }
};

// ── Export sprint summary as Excel ────────────────────────────────────────────
const exportSprintExcel = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const project = await TaskProject.findById(req.params.projectId).select('name key');
    const sprints = await TaskSprint.find({ project: req.params.projectId }).sort({ createdAt: 1 });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'TradeNXT Tasks';

    for (const sprint of sprints) {
      const ws = wb.addWorksheet(sprint.name.slice(0, 31));
      ws.columns = [
        { header: 'ID', key: 'itemId' },
        { header: 'Title', key: 'title' },
        { header: 'Type', key: 'type' },
        { header: 'Status', key: 'status' },
        { header: 'Priority', key: 'priority' },
        { header: 'Assignee', key: 'assignee' },
        { header: 'Story Points', key: 'storyPoints' },
        { header: 'Due Date', key: 'dueDate' },
      ];
      styleHeader(ws, 1, [12, 45, 14, 14, 12, 22, 12, 14]);

      const items = await WorkItem.find({ project: req.params.projectId, sprint: sprint._id })
        .populate('assignee', USER_FIELDS)
        .sort({ order: 1 });

      items.forEach(item => {
        ws.addRow({
          itemId: item.itemId,
          title: item.title,
          type: item.type,
          status: item.status,
          priority: item.priority,
          assignee: userName(item.assignee),
          storyPoints: item.storyPoints != null ? item.storyPoints : '',
          dueDate: fmtDate(item.dueDate),
        });
      });

      const total = items.length;
      const done = items.filter(i => ['resolved', 'closed'].includes(i.status)).length;
      const pts = items.reduce((s, i) => s + (i.storyPoints || 0), 0);
      ws.addRow([]);
      const sumRow = ws.addRow(['', `${done}/${total} completed · ${pts} pts`, '', '', '', '', pts]);
      sumRow.font = { bold: true };
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${project ? project.key : 'project'}-sprints-${Date.now()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('[exportSprintExcel]', err);
    res.status(500).json({ error: 'Export failed' });
  }
};

// ── Export work logs as Excel ─────────────────────────────────────────────────
const exportWorkLogsExcel = async (req, res) => {
  try {
    const { projectId, userId, startDate, endDate } = req.query;
    const filter = {};
    if (projectId) filter.project = projectId;
    if (userId) filter.user = userId;
    if (startDate || endDate) {
      filter.workDate = {};
      if (startDate) filter.workDate.$gte = new Date(startDate);
      if (endDate) filter.workDate.$lte = new Date(endDate);
    }

    const logs = await WorkLog.find(filter)
      .populate('user', USER_FIELDS)
      .populate('workItem', 'itemId title type')
      .populate('project', 'name key')
      .sort({ workDate: -1 })
      .limit(5000);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'TradeNXT Tasks';
    const ws = wb.addWorksheet('Work Logs');
    ws.columns = [
      { header: 'Date', key: 'date' },
      { header: 'Employee', key: 'user' },
      { header: 'Project', key: 'project' },
      { header: 'Work Item', key: 'workItem' },
      { header: 'Title', key: 'title' },
      { header: 'Category', key: 'category' },
      { header: 'Hours', key: 'hours' },
      { header: 'Minutes', key: 'minutes' },
      { header: 'Total Hours', key: 'totalHours' },
      { header: 'Description', key: 'description' },
    ];
    styleHeader(ws, 1, [14, 22, 16, 12, 40, 16, 10, 10, 12, 40]);

    logs.forEach(log => {
      ws.addRow({
        date: fmtDate(log.workDate),
        user: userName(log.user),
        project: log.project ? log.project.key : '',
        workItem: log.workItem ? log.workItem.itemId : '',
        title: log.workItem ? log.workItem.title : '',
        category: log.category,
        hours: log.hours,
        minutes: log.minutes,
        totalHours: Math.round(log.totalMinutes / 60 * 100) / 100,
        description: log.description || '',
      });
    });

    ws.addRow([]);
    const totalMins = logs.reduce((s, l) => s + l.totalMinutes, 0);
    const sumRow = ws.addRow(['', '', '', '', `Total: ${logs.length} entries`, '', '', '', Math.round(totalMins / 60 * 100) / 100]);
    sumRow.font = { bold: true };

    ws.autoFilter = { from: 'A1', to: 'J1' };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="work-logs-${Date.now()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[exportWorkLogsExcel]', err);
    res.status(500).json({ error: 'Export failed' });
  }
};

module.exports = {
  exportWorkItemsExcel,
  exportTimesheetsExcel,
  exportWorkItemsPDF,
  exportSprintExcel,
  exportWorkLogsExcel,
};
