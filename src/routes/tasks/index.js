const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middleware/auth');
const projectCtrl = require('../../controllers/tasks/projectController');
const sprintCtrl = require('../../controllers/tasks/sprintController');
const workItemCtrl = require('../../controllers/tasks/workItemController');
const commentCtrl = require('../../controllers/tasks/commentController');
const reportCtrl = require('../../controllers/tasks/reportController');
const employeeCtrl = require('../../controllers/tasks/employeeController');
const workLogCtrl = require('../../controllers/tasks/workLogController');
const analyticsCtrl = require('../../controllers/tasks/analyticsController');
const relationCtrl = require('../../controllers/tasks/relationController');
const releaseCtrl = require('../../controllers/tasks/releaseController');
const milestoneCtrl = require('../../controllers/tasks/milestoneController');
const customFieldCtrl = require('../../controllers/tasks/customFieldController');
const attachmentCtrl = require('../../controllers/tasks/attachmentController');
const automationCtrl = require('../../controllers/tasks/automationController');
const exportCtrl = require('../../controllers/tasks/exportController');

// All routes require authentication
router.use(authenticate);

// ── Projects ──────────────────────────────────────────────────────────────────
router.get('/projects', projectCtrl.listProjects);
router.post('/projects', projectCtrl.createProject);
router.get('/projects/:id', projectCtrl.getProject);
router.put('/projects/:id', projectCtrl.updateProject);
router.delete('/projects/:id', projectCtrl.deleteProject);
router.get('/projects/:id/stats', projectCtrl.getProjectStats);

// Members
router.get('/projects/:id/members', projectCtrl.getMembers);
router.post('/projects/:id/members', projectCtrl.addMember);
router.put('/projects/:id/members/:userId', projectCtrl.updateMember);
router.delete('/projects/:id/members/:userId', projectCtrl.removeMember);
router.get('/projects/:id/members/assignees', projectCtrl.getAssignees);

// ── Sprints ───────────────────────────────────────────────────────────────────
router.get('/projects/:projectId/sprints', sprintCtrl.listSprints);
router.post('/projects/:projectId/sprints', sprintCtrl.createSprint);
router.get('/projects/:projectId/sprints/:sprintId', sprintCtrl.getSprint);
router.put('/projects/:projectId/sprints/:sprintId', sprintCtrl.updateSprint);
router.delete('/projects/:projectId/sprints/:sprintId', sprintCtrl.deleteSprint);
router.post('/projects/:projectId/sprints/:sprintId/start', sprintCtrl.startSprint);
router.post('/projects/:projectId/sprints/:sprintId/complete', sprintCtrl.completeSprint);

// ── Work Items ────────────────────────────────────────────────────────────────
router.get('/projects/:projectId/items', workItemCtrl.listWorkItems);
router.post('/projects/:projectId/items', workItemCtrl.createWorkItem);
router.get('/projects/:projectId/items/:itemId', workItemCtrl.getWorkItem);
router.put('/projects/:projectId/items/:itemId', workItemCtrl.updateWorkItem);
router.patch('/projects/:projectId/items/:itemId/status', workItemCtrl.updateStatus);
router.delete('/projects/:projectId/items/:itemId', workItemCtrl.deleteWorkItem);
router.post('/projects/:projectId/items/bulk-update', workItemCtrl.bulkUpdateWorkItems);
router.post('/projects/:projectId/items/reorder', workItemCtrl.reorderWorkItems);

// Attachments on work items
router.get('/projects/:projectId/items/:itemId/attachments', attachmentCtrl.listAttachments);
router.post('/projects/:projectId/items/:itemId/attachments', attachmentCtrl.uploadAttachment);
router.get('/projects/:projectId/items/:itemId/attachments/:attachmentId/download', attachmentCtrl.downloadAttachment);
router.delete('/projects/:projectId/items/:itemId/attachments/:attachmentId', attachmentCtrl.deleteAttachment);

// Relations
router.get('/projects/:projectId/items/:itemId/relations', relationCtrl.listRelations);
router.post('/projects/:projectId/items/:itemId/relations', relationCtrl.createRelation);
router.delete('/projects/:projectId/items/:itemId/relations/:relationId', relationCtrl.deleteRelation);

// Comments
router.get('/projects/:projectId/items/:itemId/comments', commentCtrl.listComments);
router.post('/projects/:projectId/items/:itemId/comments', commentCtrl.createComment);
router.put('/projects/:projectId/items/:itemId/comments/:commentId', commentCtrl.updateComment);
router.delete('/projects/:projectId/items/:itemId/comments/:commentId', commentCtrl.deleteComment);

// Activity
router.get('/projects/:projectId/items/:itemId/activity', commentCtrl.listActivity);

// Project Reports
router.get('/projects/:projectId/reports/burndown', reportCtrl.getBurndown);
router.get('/projects/:projectId/reports/velocity', reportCtrl.getVelocity);
router.get('/projects/:projectId/reports/workload', reportCtrl.getWorkload);

// ── Releases ──────────────────────────────────────────────────────────────────
router.get('/projects/:projectId/releases', releaseCtrl.listReleases);
router.post('/projects/:projectId/releases', releaseCtrl.createRelease);
router.get('/projects/:projectId/releases/:releaseId', releaseCtrl.getRelease);
router.put('/projects/:projectId/releases/:releaseId', releaseCtrl.updateRelease);
router.delete('/projects/:projectId/releases/:releaseId', releaseCtrl.deleteRelease);
router.post('/projects/:projectId/releases/:releaseId/items', releaseCtrl.addWorkItem);
router.delete('/projects/:projectId/releases/:releaseId/items/:workItemId', releaseCtrl.removeWorkItem);
router.get('/projects/:projectId/releases/:releaseId/notes', releaseCtrl.generateReleaseNotes);

// ── Milestones ────────────────────────────────────────────────────────────────
router.get('/projects/:projectId/milestones', milestoneCtrl.listMilestones);
router.post('/projects/:projectId/milestones', milestoneCtrl.createMilestone);
router.put('/projects/:projectId/milestones/:milestoneId', milestoneCtrl.updateMilestone);
router.delete('/projects/:projectId/milestones/:milestoneId', milestoneCtrl.deleteMilestone);

// ── Custom Fields ─────────────────────────────────────────────────────────────
router.get('/projects/:projectId/custom-fields', customFieldCtrl.listCustomFields);
router.post('/projects/:projectId/custom-fields', customFieldCtrl.createCustomField);
router.put('/projects/:projectId/custom-fields/:fieldId', customFieldCtrl.updateCustomField);
router.delete('/projects/:projectId/custom-fields/:fieldId', customFieldCtrl.deleteCustomField);

// ── Automation Rules ──────────────────────────────────────────────────────────
router.get('/projects/:projectId/automations', automationCtrl.listRules);
router.post('/projects/:projectId/automations', automationCtrl.createRule);
router.put('/projects/:projectId/automations/:ruleId', automationCtrl.updateRule);
router.delete('/projects/:projectId/automations/:ruleId', automationCtrl.deleteRule);

// ── Exports ───────────────────────────────────────────────────────────────────
router.get('/projects/:projectId/export/items/xlsx', exportCtrl.exportWorkItemsExcel);
router.get('/projects/:projectId/export/items/pdf', exportCtrl.exportWorkItemsPDF);
router.get('/projects/:projectId/export/sprints/xlsx', exportCtrl.exportSprintExcel);
router.get('/export/timesheets/xlsx', exportCtrl.exportTimesheetsExcel);
router.get('/export/work-logs/xlsx', exportCtrl.exportWorkLogsExcel);

// ── Work Logs ─────────────────────────────────────────────────────────────────
router.post('/work-logs', workLogCtrl.createWorkLog);
router.get('/work-logs', workLogCtrl.listWorkLogs);
router.put('/work-logs/:logId', workLogCtrl.updateWorkLog);
router.delete('/work-logs/:logId', workLogCtrl.deleteWorkLog);

// ── Timesheets ────────────────────────────────────────────────────────────────
router.get('/timesheets/my', workLogCtrl.getMyTimesheet);
router.post('/timesheets/submit', workLogCtrl.submitTimesheet);
router.get('/timesheets', workLogCtrl.listTimesheets);
router.patch('/timesheets/:timesheetId/review', workLogCtrl.reviewTimesheet);

// ── Employees / Org ───────────────────────────────────────────────────────────
router.get('/org/stats', employeeCtrl.getOrgStats);
router.get('/org/employees', employeeCtrl.listEmployees);
router.get('/org/employees/:userId', employeeCtrl.getEmployee);
router.put('/org/employees/:userId/profile', employeeCtrl.updateEmployeeProfile);

// ── Analytics ─────────────────────────────────────────────────────────────────
router.get('/analytics/org', analyticsCtrl.getOrgAnalytics);
router.get('/analytics/team', analyticsCtrl.getTeamAnalytics);
router.get('/analytics/time', analyticsCtrl.getTimeAnalytics);
router.get('/analytics/employees/:userId', analyticsCtrl.getEmployeeAnalytics);

// ── Global ────────────────────────────────────────────────────────────────────
router.get('/my-work', workItemCtrl.getMyWork);
router.get('/search', workItemCtrl.searchItems);

// Notifications
router.get('/notifications', commentCtrl.listNotifications);
router.patch('/notifications/:id/read', commentCtrl.markNotificationRead);
router.patch('/notifications/read-all', commentCtrl.markAllNotificationsRead);

module.exports = router;
