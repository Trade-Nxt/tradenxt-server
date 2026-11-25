const CustomField = require('../../models/tasks/CustomField');
const { checkProjectAccess, requireProjectRole } = require('./projectController');

const safeId = (user) => user._id === 'admin' ? null : user._id;

const listCustomFields = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { includeArchived, type } = req.query;
    const filter = { project: req.params.projectId };
    if (!includeArchived || includeArchived === 'false') filter.isActive = true;
    if (type) filter.applicableTypes = type;

    const fields = await CustomField.find(filter).sort({ displayOrder: 1, createdAt: 1 });
    res.json({ fields });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch custom fields' });
  }
};

const createCustomField = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const { name, key, description, fieldType, required, defaultValue, options, displayOrder, applicableTypes } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Field name is required' });
    if (!key?.trim()) return res.status(400).json({ error: 'Field key is required' });
    if (!fieldType) return res.status(400).json({ error: 'Field type is required' });

    const safeKey = key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');

    const existing = await CustomField.findOne({ project: req.params.projectId, key: safeKey });
    if (existing) return res.status(400).json({ error: `Field key "${safeKey}" already exists in this project` });

    const field = await CustomField.create({
      project: req.params.projectId,
      name: name.trim(),
      key: safeKey,
      description: description || '',
      fieldType,
      required: !!required,
      defaultValue: defaultValue ?? null,
      options: Array.isArray(options) ? options.filter(Boolean) : [],
      displayOrder: displayOrder ?? 0,
      applicableTypes: Array.isArray(applicableTypes) ? applicableTypes : [],
      createdBy: safeId(req.user),
    });

    res.status(201).json({ field });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code === 11000) return res.status(400).json({ error: 'Field key already exists' });
    res.status(500).json({ error: 'Failed to create custom field' });
  }
};

const updateCustomField = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin', 'project_manager']);
    const field = await CustomField.findOne({ _id: req.params.fieldId, project: req.params.projectId });
    if (!field) return res.status(404).json({ error: 'Custom field not found' });

    // key is immutable after creation to preserve existing data
    const allowed = ['name', 'description', 'required', 'defaultValue', 'options', 'displayOrder', 'applicableTypes', 'isActive'];
    allowed.forEach(f => { if (req.body[f] !== undefined) field[f] = req.body[f]; });
    await field.save();
    res.json({ field });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update custom field' });
  }
};

const deleteCustomField = async (req, res) => {
  try {
    await requireProjectRole(req.user, req.params.projectId, ['project_admin']);
    const field = await CustomField.findOne({ _id: req.params.fieldId, project: req.params.projectId });
    if (!field) return res.status(404).json({ error: 'Custom field not found' });
    // Soft-delete to preserve existing work item data
    field.isActive = false;
    await field.save();
    res.json({ message: 'Custom field archived' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete custom field' });
  }
};

module.exports = { listCustomFields, createCustomField, updateCustomField, deleteCustomField };
