const WorkItemRelation = require('../../models/tasks/WorkItemRelation');
const WorkItem = require('../../models/tasks/WorkItem');
const { checkProjectAccess } = require('./projectController');

const safeId = (user) => user._id === 'admin' ? null : user._id;

const POPULATE = [
  { path: 'sourceItem', select: 'itemId title type status priority' },
  { path: 'targetItem', select: 'itemId title type status priority' },
];

// Inverse relation map — when A blocks B, B is blocked_by A
const INVERSE = {
  blocks: 'blocked_by',
  blocked_by: 'blocks',
  relates_to: 'relates_to',
  duplicates: 'is_duplicated_by',
  is_duplicated_by: 'duplicates',
  depends_on: 'is_depended_on_by',
  is_depended_on_by: 'depends_on',
};

const listRelations = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { itemId } = req.params;
    const relations = await WorkItemRelation.find({
      $or: [{ sourceItem: itemId }, { targetItem: itemId }],
    }).populate(POPULATE);
    res.json({ relations });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch relations' });
  }
};

const createRelation = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const { itemId } = req.params;
    const { targetItemId, relationType } = req.body;

    if (!targetItemId || !relationType) {
      return res.status(400).json({ error: 'targetItemId and relationType are required' });
    }
    if (targetItemId === itemId) {
      return res.status(400).json({ error: 'A work item cannot relate to itself' });
    }

    const targetItem = await WorkItem.findById(targetItemId);
    if (!targetItem) return res.status(404).json({ error: 'Target work item not found' });

    const actorId = safeId(req.user);

    // Create the forward relation
    const relation = await WorkItemRelation.create({
      sourceItem: itemId,
      targetItem: targetItemId,
      project: req.params.projectId,
      relationType,
      createdBy: actorId,
    });

    // Create the inverse relation (bidirectional)
    const inverseType = INVERSE[relationType];
    if (inverseType && inverseType !== relationType) {
      await WorkItemRelation.findOneAndUpdate(
        { sourceItem: targetItemId, targetItem: itemId, relationType: inverseType },
        { sourceItem: targetItemId, targetItem: itemId, project: req.params.projectId, relationType: inverseType, createdBy: actorId },
        { upsert: true }
      ).catch(() => {}); // Non-fatal if inverse already exists
    }

    const populated = await WorkItemRelation.findById(relation._id).populate(POPULATE);
    res.status(201).json({ relation: populated });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ error: 'This relation already exists' });
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to create relation' });
  }
};

const deleteRelation = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const relation = await WorkItemRelation.findById(req.params.relationId);
    if (!relation) return res.status(404).json({ error: 'Relation not found' });

    // Remove both directions
    const inverseType = INVERSE[relation.relationType];
    await Promise.all([
      WorkItemRelation.deleteOne({ _id: relation._id }),
      inverseType ? WorkItemRelation.deleteOne({
        sourceItem: relation.targetItem,
        targetItem: relation.sourceItem,
        relationType: inverseType,
      }) : Promise.resolve(),
    ]);

    res.json({ message: 'Relation removed' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete relation' });
  }
};

module.exports = { listRelations, createRelation, deleteRelation };
