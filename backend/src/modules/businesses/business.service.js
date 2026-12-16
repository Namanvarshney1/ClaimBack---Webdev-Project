const env = require('../../config/env');
const {
  ROLES,
  BUSINESS_TYPES,
  BUSINESS_STATUSES,
  BUSINESS_TYPE_TO_ROLE,
  MEMBERSHIP_ROLES,
  MEMBERSHIP_STATUSES,
  INVITATION_STATUSES,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
} = require('../../config/constants');
const {
  businessRepository,
  membershipRepository,
  invitationRepository,
  relationshipRepository,
  userRepository,
} = require('../../repositories');
const { generateOpaqueToken, hashToken } = require('../../utils/jwt');
const {
  sanitizeBusiness,
  sanitizeMembership,
  sanitizeInvitation,
  normalizeEmail,
} = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  NotFoundError,
  ForbiddenError,
  ConflictError,
  ValidationError,
} = require('../../utils/AppError');

async function createBusiness(actor, payload) {
  const isSuperAdmin = actor.role === ROLES.SUPER_ADMIN;
  if (!isSuperAdmin) {
    const expectedRole = BUSINESS_TYPE_TO_ROLE[payload.businessType];
    if (!expectedRole || expectedRole !== actor.role) {
      throw new ForbiddenError(
        `Your role (${actor.role}) cannot create a ${payload.businessType} workspace`
      );
    }
  }

  const existing = await businessRepository.findByEmail(payload.email);
  if (existing) {
    throw new ConflictError('A business with this email already exists', [
      { field: 'email', message: 'Business email is already registered' },
    ]);
  }

  const status = isSuperAdmin && payload.status
    ? payload.status
    : isSuperAdmin
      ? BUSINESS_STATUSES.ACTIVE
      : BUSINESS_STATUSES.PENDING_VERIFICATION;

  const business = await businessRepository.create({
    ...payload,
    status,
  });

  await auditLogService.recordAudit({
    actor,
    businessId: business.id,
    action: 'BUSINESS_CREATED',
    entityType: 'Business',
    entityId: business.id,
    description: `Business "${business.name}" (${business.businessType}) created`,
    after: { name: business.name, businessType: business.businessType, status: business.status },
  });

  if (!isSuperAdmin) {
    await membershipRepository.create({
      userId: actor.id,
      businessId: business.id,
      role: MEMBERSHIP_ROLES.ADMIN,
      permissions: ['manage_business', 'manage_members', 'manage_relationships'],
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: actor.id,
      joinedAt: new Date(),
    });
  }

  return sanitizeBusiness(business);
}

async function listBusinesses(actor, query) {
  if (actor.role === ROLES.SUPER_ADMIN) {
    const result = await businessRepository.list(query);
    return {
      businesses: result.items.map(sanitizeBusiness),
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
      },
    };
  }

  if (actor.role === ROLES.CUSTOMER) {
    throw new ForbiddenError('Customers do not have access to business workspaces');
  }

  const memberships = await membershipRepository.findByUserId(actor.id);
  const authorizedIds = memberships
    .filter((m) => m.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE)
    .map((m) => m.businessId);

  if (authorizedIds.length === 0) {
    return {
      businesses: [],
      pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 1 },
    };
  }

  const result = await businessRepository.list({
    ...query,
    ids: authorizedIds,
  });

  return {
    businesses: result.items.map(sanitizeBusiness),
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getBusinessDetails(tenantContext) {
  return {
    business: tenantContext.business,
    membership: tenantContext.membership,
  };
}

async function updateBusiness(businessId, payload, actor = null) {
  if (payload.email) {
    const existing = await businessRepository.findByEmail(payload.email);
    if (existing && existing.id !== businessId) {
      throw new ConflictError('Another business already uses this email', [
        { field: 'email', message: 'Business email is already in use' },
      ]);
    }
  }

  const before = await businessRepository.findById(businessId);
  const updated = await businessRepository.updateById(businessId, payload);
  if (!updated) {
    throw new NotFoundError('Business workspace not found');
  }
  await auditLogService.recordAudit({
    actor,
    businessId: updated.id,
    action: 'BUSINESS_UPDATED',
    entityType: 'Business',
    entityId: updated.id,
    description: `Business workspace "${updated.name}" updated`,
    before: before ? { name: before.name, status: before.status } : null,
    after: { name: updated.name, status: updated.status },
  });
  return sanitizeBusiness(updated);
}

async function updateBusinessStatus(businessId, { status }, actor = null) {
  const before = await businessRepository.findById(businessId);
  const beforeStatus = before ? before.status : null;
  const updated = await businessRepository.updateById(businessId, { status });
  if (!updated) {
    throw new NotFoundError('Business workspace not found');
  }
  await auditLogService.recordAudit({
    actor,
    actorRole: actor?.role || 'super_admin',
    businessId: updated.id,
    action: 'BUSINESS_STATUS_UPDATED',
    entityType: 'Business',
    entityId: updated.id,
    description: `Business "${updated.name}" status changed to ${status}`,
    before: beforeStatus ? { status: beforeStatus } : null,
    after: { status },
  });
  return sanitizeBusiness(updated);
}

async function listBusinessMembers(businessId) {
  const memberships = await membershipRepository.findByBusinessId(businessId);
  const items = [];
  for (const m of memberships) {
    const user = await userRepository.findById(m.userId);
    items.push(sanitizeMembership(m, null, user));
  }
  return items;
}

async function inviteMember(actor, businessId, { email, role, permissions, expiresInDays }) {
  const normalized = normalizeEmail(email);
  const existingUser = await userRepository.findByEmail(normalized);

  if (existingUser) {
    const existingMembership = await membershipRepository.findByUserAndBusiness(
      existingUser.id,
      businessId
    );
    if (existingMembership && existingMembership.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE) {
      throw new ConflictError('User is already an active member of this business', [
        { field: 'email', message: 'User already belongs to this workspace' },
      ]);
    }
  }

  const pendingInvite = await invitationRepository.findPendingByBusinessAndEmail(
    businessId,
    normalized
  );
  if (pendingInvite && new Date(pendingInvite.expiresAt).getTime() > Date.now()) {
    throw new ConflictError('A pending invitation already exists for this email', [
      { field: 'email', message: 'Pending invitation already sent to this email' },
    ]);
  }

  const rawToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const invitation = await invitationRepository.create({
    businessId,
    email: normalized,
    role,
    permissions,
    tokenHash: hashToken(rawToken),
    status: INVITATION_STATUSES.PENDING,
    invitedBy: actor.id,
    expiresAt,
  });

  await auditLogService.recordAudit({
    actor,
    businessId,
    action: 'MEMBERSHIP_INVITATION_CREATED',
    entityType: 'BusinessInvitation',
    entityId: invitation.id,
    description: `Invited ${normalized} with role ${role}`,
    after: { email: normalized, role, permissions },
  });

  return {
    invitation: sanitizeInvitation(invitation),
    invitationTokenPreview: env.NODE_ENV !== 'production' ? rawToken : null,
  };
}

async function listBusinessInvitations(businessId) {
  const invitations = await invitationRepository.findByBusinessId(businessId);
  return invitations.map(sanitizeInvitation);
}

async function acceptInvitation(actor, { token }) {
  const invitation = await invitationRepository.findByTokenHash(hashToken(token));
  if (!invitation) {
    throw new ValidationError('Invalid invitation token', [
      { field: 'token', message: 'Invitation token is invalid' },
    ], 400);
  }

  if (invitation.status !== INVITATION_STATUSES.PENDING) {
    throw new ValidationError(`Invitation is no longer valid (${invitation.status})`, [
      { field: 'token', message: `Invitation status is ${invitation.status}` },
    ], 400);
  }

  if (new Date(invitation.expiresAt).getTime() <= Date.now()) {
    await invitationRepository.updateById(invitation.id, {
      status: INVITATION_STATUSES.EXPIRED,
    });
    throw new ValidationError('Invitation has expired', [
      { field: 'token', message: 'Invitation token has expired' },
    ], 400);
  }

  if (normalizeEmail(actor.email) !== invitation.email) {
    throw new ForbiddenError('This invitation was issued for a different email address');
  }

  const business = await businessRepository.findById(invitation.businessId);
  if (!business) {
    throw new NotFoundError('Target business workspace no longer exists');
  }
  if (
    business.status === BUSINESS_STATUSES.SUSPENDED ||
    business.status === BUSINESS_STATUSES.DEACTIVATED
  ) {
    throw new ForbiddenError(`Target business workspace is currently ${business.status}`);
  }

  const mappedRole = BUSINESS_TYPE_TO_ROLE[business.businessType];
  if (
    actor.role !== ROLES.CUSTOMER &&
    actor.role !== ROLES.SUPER_ADMIN &&
    mappedRole &&
    actor.role !== mappedRole
  ) {
    throw new ForbiddenError(
      `Accounts with role ${actor.role} cannot accept invitations for a ${business.businessType} workspace`
    );
  }

  const existingMembership = await membershipRepository.findByUserAndBusiness(
    actor.id,
    business.id
  );

  let membership;
  if (existingMembership) {
    membership = await membershipRepository.updateById(existingMembership.id, {
      role: invitation.role,
      permissions: invitation.permissions,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      joinedAt: new Date(),
    });
  } else {
    membership = await membershipRepository.create({
      userId: actor.id,
      businessId: business.id,
      role: invitation.role,
      permissions: invitation.permissions,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: invitation.invitedBy,
      joinedAt: new Date(),
    });
  }

  await invitationRepository.updateById(invitation.id, {
    status: INVITATION_STATUSES.ACCEPTED,
    acceptedAt: new Date(),
  });

  // Align customer role to business role when onboarding into a business workspace
  if (actor.role === ROLES.CUSTOMER) {
    const mappedRole = BUSINESS_TYPE_TO_ROLE[business.businessType];
    if (mappedRole) {
      await userRepository.updateById(actor.id, { role: mappedRole });
    }
  }

  await auditLogService.recordAudit({
    actor,
    businessId: business.id,
    action: 'MEMBERSHIP_INVITATION_ACCEPTED',
    entityType: 'BusinessMembership',
    entityId: membership.id,
    description: `${actor.email} joined ${business.name} as ${membership.role}`,
    after: { role: membership.role, status: membership.membershipStatus },
  });

  return sanitizeMembership(membership, business);
}

async function assertCanManageMembership(actor, membership) {
  if (actor.role === ROLES.SUPER_ADMIN) return;

  const actorMembership = await membershipRepository.findByUserAndBusiness(
    actor.id,
    membership.businessId
  );

  if (
    !actorMembership ||
    actorMembership.membershipStatus !== MEMBERSHIP_STATUSES.ACTIVE ||
    actorMembership.role !== MEMBERSHIP_ROLES.ADMIN
  ) {
    throw new ForbiddenError('Only a Business Admin or Super Admin can modify workspace memberships');
  }
}

async function updateMembership(actor, membershipId, payload) {
  const membership = await membershipRepository.findById(membershipId);
  if (!membership) {
    throw new NotFoundError('Membership not found');
  }

  await assertCanManageMembership(actor, membership);

  const nextRole = payload.role !== undefined ? payload.role : membership.role;
  const nextStatus =
    payload.membershipStatus !== undefined ? payload.membershipStatus : membership.membershipStatus;
  if (
    membership.role === MEMBERSHIP_ROLES.ADMIN &&
    membership.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE &&
    (nextRole !== MEMBERSHIP_ROLES.ADMIN || nextStatus !== MEMBERSHIP_STATUSES.ACTIVE)
  ) {
    const activeMembers = await membershipRepository.findByBusinessId(membership.businessId, {
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
    });
    const otherAdmins = activeMembers.filter(
      (m) => m.id !== membership.id && m.role === MEMBERSHIP_ROLES.ADMIN
    );
    if (otherAdmins.length === 0) {
      throw new ValidationError('Cannot demote or deactivate the last active Business Admin', [
        { field: 'role', message: 'Business must retain at least one active Business Admin' },
      ], 422);
    }
  }

  const before = { role: membership.role, permissions: membership.permissions, membershipStatus: membership.membershipStatus };
  const updated = await membershipRepository.updateById(membershipId, payload);
  await auditLogService.recordAudit({
    actor,
    businessId: updated.businessId,
    action: 'MEMBERSHIP_UPDATED',
    entityType: 'BusinessMembership',
    entityId: updated.id,
    description: `Updated workspace membership ${updated.id}`,
    before,
    after: { role: updated.role, permissions: updated.permissions, membershipStatus: updated.membershipStatus },
  });
  const biz = await businessRepository.findById(updated.businessId);
  const user = await userRepository.findById(updated.userId);
  return sanitizeMembership(updated, biz, user);
}

async function revokeMembership(actor, membershipId) {
  const membership = await membershipRepository.findById(membershipId);
  if (!membership) {
    throw new NotFoundError('Membership not found');
  }

  await assertCanManageMembership(actor, membership);

  if (membership.userId === actor.id && membership.role === MEMBERSHIP_ROLES.ADMIN) {
    const activeMembers = await membershipRepository.findByBusinessId(membership.businessId, {
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
    });
    const otherAdmins = activeMembers.filter(
      (m) => m.id !== membership.id && m.role === MEMBERSHIP_ROLES.ADMIN
    );
    if (otherAdmins.length === 0) {
      throw new ValidationError('Cannot revoke the last active Business Admin', [
        { field: 'membershipId', message: 'Business must retain at least one active Business Admin' },
      ], 422);
    }
  }

  const beforeMembershipStatus = membership.membershipStatus;
  const updated = await membershipRepository.updateById(membershipId, {
    membershipStatus: MEMBERSHIP_STATUSES.REVOKED,
  });
  await auditLogService.recordAudit({
    actor,
    businessId: updated.businessId,
    action: 'MEMBERSHIP_REVOKED',
    entityType: 'BusinessMembership',
    entityId: updated.id,
    description: `Revoked membership ${updated.id}`,
    before: { membershipStatus: beforeMembershipStatus },
    after: { membershipStatus: updated.membershipStatus },
  });
  return sanitizeMembership(updated);
}

async function listBusinessRelationships(businessId) {
  const relationships = await relationshipRepository.findByBusinessId(businessId);
  const enriched = [];

  for (const rel of relationships) {
    const sourceBusiness = await businessRepository.findById(rel.sourceBusinessId);
    const targetBusiness = await businessRepository.findById(rel.targetBusinessId);
    enriched.push({
      ...rel,
      sourceBusiness: sanitizeBusiness(sourceBusiness),
      targetBusiness: sanitizeBusiness(targetBusiness),
    });
  }

  return enriched;
}

async function createBusinessRelationship(sourceBusiness, { targetBusinessId, relationshipType }, actor = null) {
  if (sourceBusiness.businessType !== BUSINESS_TYPES.MANUFACTURER) {
    throw new ValidationError('Only Manufacturer workspaces can initiate partner relationships', [
      { field: 'sourceBusinessId', message: 'Source business must be a Manufacturer' },
    ], 422);
  }
  if (sourceBusiness.status !== BUSINESS_STATUSES.ACTIVE) {
    throw new ForbiddenError(`Source business workspace is currently ${sourceBusiness.status}`);
  }

  if (sourceBusiness.id === targetBusinessId) {
    throw new ValidationError('Cannot create a relationship with the same business', [
      { field: 'targetBusinessId', message: 'Target business must be a different workspace' },
    ], 422);
  }

  const targetBusiness = await businessRepository.findById(targetBusinessId);
  if (!targetBusiness) {
    throw new NotFoundError('Target business workspace not found');
  }
  if (targetBusiness.status !== BUSINESS_STATUSES.ACTIVE) {
    throw new ValidationError('Target business workspace must be Active before authorizing a relationship', [
      { field: 'targetBusinessId', message: `Target business status is ${targetBusiness.status}` },
    ], 422);
  }

  if (
    relationshipType === RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER &&
    targetBusiness.businessType !== BUSINESS_TYPES.RETAILER
  ) {
    throw new ValidationError('Target business must be a Retailer for Manufacturer-Retailer relationship', [
      { field: 'targetBusinessId', message: 'Selected business is not a Retailer' },
    ], 422);
  }

  if (
    relationshipType === RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER &&
    targetBusiness.businessType !== BUSINESS_TYPES.SERVICE_CENTER
  ) {
    throw new ValidationError(
      'Target business must be a Service Center for Manufacturer-ServiceCenter relationship',
      [{ field: 'targetBusinessId', message: 'Selected business is not a Service Center' }],
      422
    );
  }

  const existing = await relationshipRepository.findExisting(
    sourceBusiness.id,
    targetBusiness.id,
    relationshipType
  );
  if (existing) {
    throw new ConflictError('This business relationship already exists');
  }

  const rel = await relationshipRepository.create({
    sourceBusinessId: sourceBusiness.id,
    targetBusinessId: targetBusiness.id,
    relationshipType,
    status: RELATIONSHIP_STATUSES.ACTIVE,
    authorizedAt: new Date(),
  });

  await auditLogService.recordAudit({
    actor,
    businessId: sourceBusiness.id,
    action: 'RELATIONSHIP_CREATED',
    entityType: 'BusinessRelationship',
    entityId: rel.id,
    description: `Authorized ${relationshipType} relationship with ${targetBusiness.name}`,
    after: { targetBusinessId: targetBusiness.id, relationshipType, status: rel.status },
  });

  return {
    ...rel,
    sourceBusiness: sanitizeBusiness(sourceBusiness),
    targetBusiness: sanitizeBusiness(targetBusiness),
  };
}

async function updateRelationshipStatus(actor, relationshipId, { status }) {
  const rel = await relationshipRepository.findById(relationshipId);
  if (!rel) {
    throw new NotFoundError('Business relationship not found');
  }

  if (actor.role !== ROLES.SUPER_ADMIN) {
    const sourceMembership = await membershipRepository.findByUserAndBusiness(
      actor.id,
      rel.sourceBusinessId
    );
    const isSourceAdmin =
      sourceMembership &&
      sourceMembership.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE &&
      sourceMembership.role === MEMBERSHIP_ROLES.ADMIN;

    if (!isSourceAdmin) {
      throw new ForbiddenError('Only the authorizing Manufacturer Business Admin or Super Admin can update this relationship');
    }
  }

  const updates = { status };
  if (status === RELATIONSHIP_STATUSES.ACTIVE && !rel.authorizedAt) {
    updates.authorizedAt = new Date();
  }

  const beforeRelStatus = rel.status;
  const updatedRel = await relationshipRepository.updateById(relationshipId, updates);
  await auditLogService.recordAudit({
    actor,
    businessId: rel.sourceBusinessId,
    action: 'RELATIONSHIP_STATUS_UPDATED',
    entityType: 'BusinessRelationship',
    entityId: rel.id,
    description: `Business relationship ${rel.id} moved from ${beforeRelStatus} to ${status}`,
    before: { status: beforeRelStatus },
    after: { status },
  });
  return updatedRel;
}

module.exports = {
  createBusiness,
  listBusinesses,
  getBusinessDetails,
  updateBusiness,
  updateBusinessStatus,
  listBusinessMembers,
  inviteMember,
  listBusinessInvitations,
  acceptInvitation,
  updateMembership,
  revokeMembership,
  listBusinessRelationships,
  createBusinessRelationship,
  updateRelationshipStatus,
};
