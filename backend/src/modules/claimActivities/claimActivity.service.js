const {
  claimActivityRepository,
  claimRepository,
  userRepository,
  businessRepository,
} = require('../../repositories');
const auditLogService = require('../auditLogs/auditLog.service');

const SENSITIVE_META_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'fileStorageKey',
  'buffer',
]);

function sanitizeMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (!SENSITIVE_META_KEYS.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

async function recordActivity({
  claimId,
  actor,
  businessId = null,
  activityType,
  previousStatus = null,
  newStatus = null,
  description,
  metadata = {},
}) {
  const created = await claimActivityRepository.create({
    claimId,
    actorId: actor.id,
    actorRole: actor.role,
    businessId,
    activityType,
    previousStatus,
    newStatus,
    description,
    metadata: sanitizeMetadata(metadata),
  });

  const claim = await claimRepository.findById(claimId);
  await auditLogService.recordAudit({
    actor,
    businessId: businessId || claim?.manufacturerId || null,
    action: activityType,
    entityType: 'Claim',
    entityId: claimId,
    description,
    before: previousStatus ? { status: previousStatus } : null,
    after: newStatus ? { status: newStatus } : null,
    metadata: sanitizeMetadata(metadata),
  });

  return created;
}

async function listClaimTimeline(claimId) {
  const activities = await claimActivityRepository.listByClaimId(claimId);
  const enriched = [];

  for (const act of activities) {
    const [actor, business] = await Promise.all([
      userRepository.findById(act.actorId),
      act.businessId ? businessRepository.findById(act.businessId) : null,
    ]);

    enriched.push({
      id: act.id,
      claimId: act.claimId,
      actorName: actor?.fullName || 'System User',
      actorRole: act.actorRole,
      businessName: business?.name || null,
      activityType: act.activityType,
      previousStatus: act.previousStatus,
      newStatus: act.newStatus,
      description: act.description,
      metadata: act.metadata || {},
      createdAt: act.createdAt,
    });
  }

  return enriched;
}

module.exports = {
  recordActivity,
  listClaimTimeline,
};
