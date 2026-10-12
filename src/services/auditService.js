const AuditLog = require('../models/AuditLog');

/**
 * Fire-and-forget audit logger. Never throws, never blocks a request.
 *
 * @param {Object} payload
 * @param {string|ObjectId} payload.customerId   - Root client ID (required)
 * @param {string|ObjectId} [payload.branchId]   - Branch ID if branch-scoped
 * @param {Object}          [payload.actor]       - { id, name, role, email } — from req.user
 * @param {string}          payload.category      - e.g. 'order', 'auth'
 * @param {string}          payload.action        - e.g. 'order.placed'
 * @param {string}          payload.description   - Human-readable summary
 * @param {string}          [payload.entityType]  - e.g. 'order'
 * @param {string|ObjectId} [payload.entityId]    - Document _id
 * @param {string}          [payload.entityRef]   - e.g. order number
 * @param {Object}          [payload.metadata]    - Diff / extra context
 * @param {string}          [payload.ipAddress]   - For auth events
 * @param {string}          [payload.status]      - 'success' | 'failed'
 * @param {string}          [payload.errorMessage]
 */
const logAudit = (payload) => {
  // Guard: customerId is required — skip silently if missing (non-fatal)
  if (!payload.customerId) {
    if (process.env.NODE_ENV === 'local' || process.env.NODE_ENV === 'development') {
      console.warn('[AuditLog] Skipped — customerId missing for action:', payload.action);
    }
    return;
  }

  // Resolve actor fields from req.user-style object
  const actor = payload.actor || {};
  const doc = {
    customerId: payload.customerId,
    branchId:   payload.branchId   || null,
    actorId:    actor.id   || actor._id?.toString() || null,
    actorName:  actor.name || (actor.firstName ? `${actor.firstName} ${actor.lastName || ''}`.trim() : 'System'),
    actorRole:  actor.role || actor.userType || 'system',
    actorEmail: actor.email || null,
    category:   payload.category,
    action:     payload.action,
    description: payload.description,
    entityType: payload.entityType  || null,
    entityId:   payload.entityId    || null,
    entityRef:  payload.entityRef   || null,
    metadata:   payload.metadata    || null,
    ipAddress:  payload.ipAddress   || null,
    status:     payload.status      || 'success',
    errorMessage: payload.errorMessage || null
  };

  // Fire and forget — intentionally not awaited
  AuditLog.create(doc).catch(err =>
    console.error('[AuditLog] Failed to write audit log:', err.message)
  );
};

/**
 * Query audit logs with filters and pagination.
 */
const getAuditLogs = async ({
  customerId,
  branchId,
  category,
  action,
  startDate,
  endDate,
  status,
  search,
  excludeActorIds,
  excludeActorRoles,
  page = 1,
  limit = 50
} = {}) => {
  const filter = {};

  if (customerId) filter.customerId = customerId;
  if (branchId)   filter.branchId   = branchId;
  if (category)   filter.category   = category;
  if (action)     filter.action     = action;
  if (status)     filter.status     = status;
  if (excludeActorIds?.length)   filter.actorId   = { $nin: excludeActorIds };
  if (excludeActorRoles?.length) filter.actorRole = { $nin: excludeActorRoles };

  // Full-text search across description, actorName, entityRef, action
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: 'i' };
    filter.$or = [
      { description: regex },
      { actorName:   regex },
      { entityRef:   regex },
      { action:      regex }
    ];
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('customerId', 'companyName customerCode clientHandle')
      .populate('branchId', 'branchName branchCode companyName')
      .lean(),
    AuditLog.countDocuments(filter)
  ]);

  return {
    logs,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit)
  };
};

module.exports = { logAudit, getAuditLogs };
