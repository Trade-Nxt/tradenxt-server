const AutomationRule = require('../../models/tasks/AutomationRule');
const WorkItem = require('../../models/tasks/WorkItem');
const WorkItemActivity = require('../../models/tasks/WorkItemActivity');
const { checkProjectAccess, requireProjectRole } = require('./projectController');
const { notify } = require('../../services/tasks/notificationService');

const safeId = (user) => user._id === 'admin' ? null : user._id;

// ── List rules ────────────────────────────────────────────────────────────────
const listRules = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const rules = await AutomationRule.find({ project: req.params.projectId })
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 });
    res.json({ rules });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch automation rules' });
  }
};

// ── Create rule ───────────────────────────────────────────────────────────────
const createRule = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const { name, description, trigger, conditions, actions } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Rule name is required' });
    if (!trigger?.event) return res.status(400).json({ error: 'Trigger event is required' });
    if (!Array.isArray(actions) || actions.length === 0) return res.status(400).json({ error: 'At least one action is required' });

    const rule = await AutomationRule.create({
      project: req.params.projectId,
      name: name.trim(),
      description: description || '',
      trigger,
      conditions: Array.isArray(conditions) ? conditions : [],
      actions,
      createdBy: safeId(req.user),
    });

    res.status(201).json({ rule });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to create automation rule' });
  }
};

// ── Update rule ───────────────────────────────────────────────────────────────
const updateRule = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const rule = await AutomationRule.findOne({ _id: req.params.ruleId, project: req.params.projectId });
    if (!rule) return res.status(404).json({ error: 'Rule not found' });

    const allowed = ['name', 'description', 'isEnabled', 'trigger', 'conditions', 'actions'];
    allowed.forEach(f => { if (req.body[f] !== undefined) rule[f] = req.body[f]; });
    await rule.save();
    res.json({ rule });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update rule' });
  }
};

// ── Delete rule ───────────────────────────────────────────────────────────────
const deleteRule = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin']);
    await AutomationRule.deleteOne({ _id: req.params.ruleId, project: req.params.projectId });
    res.json({ message: 'Rule deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete rule' });
  }
};

// ── Execute automation rules for an event ────────────────────────────────────
/**
 * Called internally after work item mutations.
 * @param {string} event - trigger event name
 * @param {object} workItem - the affected work item (Mongoose doc or plain object)
 * @param {object} context - { actorId, projectId, oldStatus? }
 */
async function executeAutomations(event, workItem, context = {}) {
  try {
    const rules = await AutomationRule.find({
      project: workItem.project || context.projectId,
      isEnabled: true,
      'trigger.event': event,
    });

    for (const rule of rules) {
      try {
        if (!matchesConditions(rule.conditions, workItem, context)) continue;
        await applyActions(rule.actions, workItem, context);
        rule.lastExecutedAt = new Date();
        rule.executionCount = (rule.executionCount || 0) + 1;
        await rule.save().catch(() => {});
      } catch (actionErr) {
        rule.failureCount = (rule.failureCount || 0) + 1;
        rule.lastError = actionErr.message;
        await rule.save().catch(() => {});
      }
    }
  } catch (err) {
    console.error('[executeAutomations] Error:', err.message);
  }
}

function matchesConditions(conditions, workItem, context) {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every(cond => {
    const val = workItem[cond.field];
    const strVal = val?.toString?.() || '';
    switch (cond.operator) {
      case 'equals': return strVal === String(cond.value ?? '');
      case 'not_equals': return strVal !== String(cond.value ?? '');
      case 'in': return Array.isArray(cond.value) && cond.value.map(String).includes(strVal);
      case 'not_in': return Array.isArray(cond.value) && !cond.value.map(String).includes(strVal);
      case 'is_empty': return !val;
      case 'is_not_empty': return !!val;
      default: return true;
    }
  });
}

async function applyActions(actions, workItem, context) {
  const updates = {};
  for (const action of actions) {
    switch (action.type) {
      case 'set_status':
        if (action.value) updates.status = action.value;
        break;
      case 'set_priority':
        if (action.value) updates.priority = action.value;
        break;
      case 'assign_to':
        updates.assignee = action.value || null;
        break;
      case 'add_label':
        if (action.value && !workItem.tags?.includes(action.value)) {
          updates.$addToSet = { tags: action.value };
        }
        break;
      case 'remove_label':
        if (action.value) updates.$pull = { tags: action.value };
        break;
      case 'move_to_sprint':
        updates.sprint = action.value || null;
        break;
      case 'add_comment':
        if (action.value) {
          const WorkItemComment = require('../../models/tasks/WorkItemComment');
          await WorkItemComment.create({
            workItem: workItem._id,
            author: null,
            content: `[Automation] ${action.value}`,
          }).catch(() => {});
        }
        break;
      case 'notify_assignee':
        if (workItem.assignee) {
          await notify({
            recipient: workItem.assignee,
            actor: context.actorId || null,
            type: 'automation',
            message: action.value || `Automation triggered on ${workItem.itemId}`,
            workItem: workItem._id,
            project: workItem.project,
          });
        }
        break;
      case 'notify_reporter':
        if (workItem.reporter) {
          await notify({
            recipient: workItem.reporter,
            actor: context.actorId || null,
            type: 'automation',
            message: action.value || `Automation triggered on ${workItem.itemId}`,
            workItem: workItem._id,
            project: workItem.project,
          });
        }
        break;
      case 'set_due_date_offset':
        if (action.value != null) {
          const d = new Date();
          d.setDate(d.getDate() + Number(action.value));
          updates.dueDate = d;
        }
        break;
    }
  }

  // Apply field updates
  const plainUpdates = {};
  for (const [k, v] of Object.entries(updates)) {
    if (!k.startsWith('$')) plainUpdates[k] = v;
  }
  const mongoUpdates = {};
  if (Object.keys(plainUpdates).length) mongoUpdates.$set = plainUpdates;
  if (updates.$addToSet) mongoUpdates.$addToSet = updates.$addToSet;
  if (updates.$pull) mongoUpdates.$pull = updates.$pull;

  if (Object.keys(mongoUpdates).length) {
    await WorkItem.updateOne({ _id: workItem._id }, mongoUpdates);
    if (context.actorId) {
      await WorkItemActivity.create({
        workItem: workItem._id,
        project: workItem.project,
        actor: context.actorId,
        action: 'automation rule applied',
      }).catch(() => {});
    }
  }
}

module.exports = { listRules, createRule, updateRule, deleteRule, executeAutomations };
