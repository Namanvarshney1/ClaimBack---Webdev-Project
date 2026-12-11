const { ROLES } = require('../../config/constants');
const {
  claimRepository,
  registrationRepository,
  serviceRequestRepository,
  productRepository,
  warrantyPolicyRepository,
  businessRepository,
  userRepository,
} = require('../../repositories');
const { resolveAnalyticsDateRange } = require('../../utils/dateRange');
const { ForbiddenError } = require('../../utils/AppError');

const METRIC_DEFINITIONS = Object.freeze({
  claimsDateField: 'submittedAt || createdAt (UTC)',
  registrationsDateField: 'createdAt (UTC)',
  servicesDateField: 'createdAt (UTC)',
  avgClaimResolutionTime:
    'Mean elapsed hours/days from submittedAt to resolvedAt for claims in Resolved or Closed status',
  avgServiceTurnaroundTime:
    'Mean elapsed hours/days from acceptedAt (or createdAt fallback) to completedAt across completed service requests',
  expiringSoonWindow: 'Active warranties expiring within 30 calendar days from query timestamp',
});

function buildRoleScope(actor, tenant) {
  if (actor.role === ROLES.CUSTOMER) {
    return {
      role: ROLES.CUSTOMER,
      scopeType: 'customer',
      customerId: actor.id,
      manufacturerId: '',
      retailerId: '',
      serviceCenterId: '',
      assignedServiceCenterId: '',
    };
  }
  if (actor.role === ROLES.MANUFACTURER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active manufacturer workspace is required for analytics');
    }
    return {
      role: ROLES.MANUFACTURER,
      scopeType: 'manufacturer',
      businessName: tenant.business?.name || '',
      customerId: '',
      manufacturerId: tenant.businessId,
      retailerId: '',
      serviceCenterId: '',
      assignedServiceCenterId: '',
    };
  }
  if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active retailer workspace is required for analytics');
    }
    return {
      role: ROLES.RETAILER,
      scopeType: 'retailer',
      businessName: tenant.business?.name || '',
      customerId: '',
      manufacturerId: '',
      retailerId: tenant.businessId,
      serviceCenterId: '',
      assignedServiceCenterId: '',
    };
  }
  if (actor.role === ROLES.SERVICE_CENTER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active service center workspace is required for analytics');
    }
    return {
      role: ROLES.SERVICE_CENTER,
      scopeType: 'service_center',
      businessName: tenant.business?.name || '',
      customerId: '',
      manufacturerId: '',
      retailerId: '',
      serviceCenterId: tenant.businessId,
      assignedServiceCenterId: tenant.businessId,
    };
  }
  if (actor.role === ROLES.SUPER_ADMIN) {
    return {
      role: ROLES.SUPER_ADMIN,
      scopeType: 'platform',
      customerId: '',
      manufacturerId: '',
      retailerId: '',
      serviceCenterId: '',
      assignedServiceCenterId: '',
    };
  }
  throw new ForbiddenError('Insufficient permissions to access analytics');
}

function summarizeClaimRow(c) {
  return {
    id: c.id,
    claimNumber: c.claimNumber,
    issueCategory: c.issueCategory,
    status: c.status,
    eligibilityResult: c.eligibilityResult,
    submittedAt: c.submittedAt,
    updatedAt: c.updatedAt,
  };
}

function summarizeRegistrationRow(r) {
  return {
    id: r.id,
    registrationRef: r.registrationRef,
    verificationStatus: r.verificationStatus,
    warrantyStatus: r.warrantyStatus,
    warrantyExpiryDate: r.warrantyExpiryDate,
    createdAt: r.createdAt,
  };
}

function summarizeServiceRow(sr) {
  return {
    id: sr.id,
    claimId: sr.claimId,
    assignmentStatus: sr.assignmentStatus,
    repairStatus: sr.repairStatus,
    resolutionType: sr.resolutionType || null,
    createdAt: sr.createdAt,
    completedAt: sr.completedAt,
  };
}

async function getRoleScopedAnalytics(actor, tenant, query = {}, expectedRole = null) {
  if (expectedRole && actor.role !== expectedRole) {
    throw new ForbiddenError('Your role does not have permission for this analytics view');
  }

  const scope = buildRoleScope(actor, tenant);
  const range = resolveAnalyticsDateRange(query);
  const granularity = query.granularity || (range.preset === 'today' || range.preset === '7d' ? 'day' : 'month');

  const claimAggPromise =
    scope.role === ROLES.SERVICE_CENTER
      ? claimRepository.aggregateMetrics({
          assignedServiceCenterId: scope.assignedServiceCenterId,
          fromDate: range.fromDate,
          toDate: range.toDate,
          granularity,
        })
      : claimRepository.aggregateMetrics({
          customerId: scope.customerId,
          manufacturerId: scope.manufacturerId,
          retailerId: scope.retailerId,
          fromDate: range.fromDate,
          toDate: range.toDate,
          granularity,
        });

  const regAggPromise =
    scope.role === ROLES.SERVICE_CENTER
      ? Promise.resolve(null)
      : registrationRepository.aggregateMetrics({
          customerId: scope.customerId,
          manufacturerId: scope.manufacturerId,
          retailerId: scope.retailerId,
          fromDate: range.fromDate,
          toDate: range.toDate,
          granularity,
        });

  const serviceAggPromise = [ROLES.MANUFACTURER, ROLES.SERVICE_CENTER, ROLES.SUPER_ADMIN].includes(scope.role)
    ? serviceRequestRepository.aggregateMetrics({
        manufacturerId: scope.manufacturerId,
        serviceCenterId: scope.serviceCenterId,
        fromDate: range.fromDate,
        toDate: range.toDate,
        granularity,
      })
    : Promise.resolve(null);

  const [claimsAgg, regAgg, serviceAgg] = await Promise.all([
    claimAggPromise,
    regAggPromise,
    serviceAggPromise,
  ]);

  let roleSummary = {};
  if (scope.role === ROLES.CUSTOMER) {
    roleSummary = {
      totalRegisteredProducts: regAgg.totalRegistrations,
      verifiedProducts: regAgg.verifiedCount,
      pendingVerifications: regAgg.pendingVerificationCount,
      rejectedRegistrations: regAgg.rejectedCount,
      activeWarranties: regAgg.activeWarranties,
      expiringSoonWarranties: regAgg.expiringSoonCount,
      expiredWarranties: regAgg.expiredWarranties,
      totalClaims: claimsAgg.totalClaims,
      claimsAwaitingAction: claimsAgg.awaitingReview,
      openClaims: claimsAgg.openClaims,
      approvedClaims: claimsAgg.approvedClaims,
      rejectedClaims: claimsAgg.rejectedClaims,
      resolvedClaims: claimsAgg.resolvedClaims,
    };
  } else if (scope.role === ROLES.MANUFACTURER) {
    const [prodCounts, policyCounts] = await Promise.all([
      productRepository.countByScope({ manufacturerId: scope.manufacturerId }),
      warrantyPolicyRepository.countByScope({ manufacturerId: scope.manufacturerId }),
    ]);
    roleSummary = {
      totalProducts: prodCounts.total,
      activeProducts: prodCounts.active,
      totalPolicies: policyCounts.total,
      activeWarrantyPolicies: policyCounts.active,
      registeredProducts: regAgg.totalRegistrations,
      verifiedRegistrations: regAgg.verifiedCount,
      pendingVerifications: regAgg.pendingVerificationCount,
      claimsReceived: claimsAgg.totalClaims,
      claimsAwaitingReview: claimsAgg.awaitingReview,
      approvedClaims: claimsAgg.approvedClaims,
      rejectedClaims: claimsAgg.rejectedClaims,
      resolvedClaims: claimsAgg.resolvedClaims,
      avgResolutionHours: claimsAgg.avgResolutionHours,
      avgResolutionDays: claimsAgg.avgResolutionDays,
      serviceCasesAssigned: serviceAgg.assignedCases,
      activeRepairs: serviceAgg.activeRepairs,
      completedRepairs: serviceAgg.completedRepairs,
      avgServiceTurnaroundHours: serviceAgg.avgTurnaroundHours,
    };
  } else if (scope.role === ROLES.RETAILER) {
    roleSummary = {
      totalPurchaseRegistrations: regAgg.totalRegistrations,
      pendingPurchaseVerification: regAgg.pendingVerificationCount,
      verifiedPurchases: regAgg.verifiedCount,
      rejectedRegistrations: regAgg.rejectedCount,
      associatedClaims: claimsAgg.totalClaims,
      openAssociatedClaims: claimsAgg.openClaims,
    };
  } else if (scope.role === ROLES.SERVICE_CENTER) {
    roleSummary = {
      assignedCases: serviceAgg.assignedCases,
      pendingAcceptance: serviceAgg.pendingAcceptance,
      activeRepairs: serviceAgg.activeRepairs,
      completedRepairs: serviceAgg.completedRepairs,
      declinedAssignments: serviceAgg.declinedCount,
      avgTurnaroundHours: serviceAgg.avgTurnaroundHours,
      avgTurnaroundDays: serviceAgg.avgTurnaroundDays,
    };
  } else if (scope.role === ROLES.SUPER_ADMIN) {
    const [bizSummary, userSummary, prodCounts, policyCounts] = await Promise.all([
      businessRepository.aggregateSummary({ fromDate: range.fromDate, toDate: range.toDate }),
      userRepository.aggregateSummary({ fromDate: range.fromDate, toDate: range.toDate }),
      productRepository.countByScope({}),
      warrantyPolicyRepository.countByScope({}),
    ]);
    roleSummary = {
      totalBusinesses: bizSummary.totalBusinesses,
      activeBusinesses: bizSummary.activeBusinesses,
      pendingBusinesses: bizSummary.pendingBusinesses,
      suspendedBusinesses: bizSummary.suspendedBusinesses,
      businessByType: bizSummary.byType,
      totalUsers: userSummary.totalUsers,
      activeUsers: userSummary.activeUsers,
      usersByRole: userSummary.byRole,
      totalProducts: prodCounts.total,
      activeWarrantyPolicies: policyCounts.active,
      totalRegisteredProducts: regAgg.totalRegistrations,
      totalClaims: claimsAgg.totalClaims,
      openClaims: claimsAgg.openClaims,
      resolvedClaims: claimsAgg.resolvedClaims,
      avgClaimResolutionDays: claimsAgg.avgResolutionDays,
      serviceRequestsTotal: serviceAgg.assignedCases,
      completedRepairs: serviceAgg.completedRepairs,
    };
  }

  return {
    scope: {
      role: scope.role,
      scopeType: scope.scopeType,
      businessName: scope.businessName || null,
    },
    dateFilter: {
      preset: range.preset,
      fromDate: range.fromDate ? range.fromDate.toISOString() : null,
      toDate: range.toDate ? range.toDate.toISOString() : null,
      timezone: range.timezone,
      granularity,
    },
    summary: roleSummary,
    charts: {
      claimTrends: claimsAgg.trends,
      claimsByStatus: claimsAgg.statusCounts,
      claimsByProductCategory: claimsAgg.categoryCounts,
      claimsByIssueCategory: claimsAgg.issueCategoryCounts,
      registrationTrends: regAgg?.trends || [],
      registrationsByVerification: regAgg?.verificationCounts || {},
      warrantiesByStatus: regAgg?.warrantyStatusCounts || {},
      serviceTrends: serviceAgg?.trends || [],
      repairsByStatus: serviceAgg?.repairStatusCounts || {},
      resolutionsByType: serviceAgg?.resolutionCounts || {},
    },
    recentActivity: {
      claims: claimsAgg.recentClaims.map(summarizeClaimRow),
      registrations: (regAgg?.recentRegistrations || []).map(summarizeRegistrationRow),
      serviceRequests: (serviceAgg?.recentServiceRequests || []).map(summarizeServiceRow),
    },
    definitions: METRIC_DEFINITIONS,
  };
}

async function getTrends(actor, tenant, query) {
  const analytics = await getRoleScopedAnalytics(actor, tenant, query);
  return {
    scope: analytics.scope,
    dateFilter: analytics.dateFilter,
    claimTrends: analytics.charts.claimTrends,
    registrationTrends: analytics.charts.registrationTrends,
    serviceTrends: analytics.charts.serviceTrends,
    definitions: analytics.definitions,
  };
}

async function getClaimsAnalytics(actor, tenant, query) {
  const scope = buildRoleScope(actor, tenant);
  const range = resolveAnalyticsDateRange(query);
  const granularity = query.granularity || (range.preset === 'today' || range.preset === '7d' ? 'day' : 'month');
  const claimsAgg = await claimRepository.aggregateMetrics({
    customerId: scope.customerId,
    manufacturerId: scope.manufacturerId,
    retailerId: scope.retailerId,
    assignedServiceCenterId: scope.assignedServiceCenterId,
    fromDate: range.fromDate,
    toDate: range.toDate,
    granularity,
  });

  return {
    scope: { role: scope.role, scopeType: scope.scopeType },
    dateFilter: {
      preset: range.preset,
      fromDate: range.fromDate ? range.fromDate.toISOString() : null,
      toDate: range.toDate ? range.toDate.toISOString() : null,
      granularity,
    },
    metrics: {
      totalClaims: claimsAgg.totalClaims,
      awaitingReview: claimsAgg.awaitingReview,
      openClaims: claimsAgg.openClaims,
      approvedClaims: claimsAgg.approvedClaims,
      rejectedClaims: claimsAgg.rejectedClaims,
      resolvedClaims: claimsAgg.resolvedClaims,
      cancelledClaims: claimsAgg.cancelledClaims,
      avgResolutionHours: claimsAgg.avgResolutionHours,
      avgResolutionDays: claimsAgg.avgResolutionDays,
      resolvedSampleSize: claimsAgg.resolvedSampleSize,
    },
    statusCounts: claimsAgg.statusCounts,
    categoryCounts: claimsAgg.categoryCounts,
    issueCategoryCounts: claimsAgg.issueCategoryCounts,
    trends: claimsAgg.trends,
    recentClaims: claimsAgg.recentClaims.map(summarizeClaimRow),
    definitions: METRIC_DEFINITIONS,
  };
}

async function getRegistrationsAnalytics(actor, tenant, query) {
  if (actor.role === ROLES.SERVICE_CENTER) {
    throw new ForbiddenError('Service centers do not have access to registration analytics');
  }
  const scope = buildRoleScope(actor, tenant);
  const range = resolveAnalyticsDateRange(query);
  const granularity = query.granularity || (range.preset === 'today' || range.preset === '7d' ? 'day' : 'month');
  const regAgg = await registrationRepository.aggregateMetrics({
    customerId: scope.customerId,
    manufacturerId: scope.manufacturerId,
    retailerId: scope.retailerId,
    fromDate: range.fromDate,
    toDate: range.toDate,
    granularity,
  });

  return {
    scope: { role: scope.role, scopeType: scope.scopeType },
    dateFilter: {
      preset: range.preset,
      fromDate: range.fromDate ? range.fromDate.toISOString() : null,
      toDate: range.toDate ? range.toDate.toISOString() : null,
      granularity,
    },
    metrics: {
      totalRegistrations: regAgg.totalRegistrations,
      verifiedCount: regAgg.verifiedCount,
      pendingVerificationCount: regAgg.pendingVerificationCount,
      rejectedCount: regAgg.rejectedCount,
      activeWarranties: regAgg.activeWarranties,
      expiringSoonCount: regAgg.expiringSoonCount,
      expiredWarranties: regAgg.expiredWarranties,
    },
    verificationCounts: regAgg.verificationCounts,
    warrantyStatusCounts: regAgg.warrantyStatusCounts,
    trends: regAgg.trends,
    recentRegistrations: regAgg.recentRegistrations.map(summarizeRegistrationRow),
    definitions: METRIC_DEFINITIONS,
  };
}

async function getServicesAnalytics(actor, tenant, query) {
  if (![ROLES.MANUFACTURER, ROLES.SERVICE_CENTER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    throw new ForbiddenError('Service operation analytics require Manufacturer, Service Center, or Super Admin role');
  }
  const scope = buildRoleScope(actor, tenant);
  const range = resolveAnalyticsDateRange(query);
  const granularity = query.granularity || (range.preset === 'today' || range.preset === '7d' ? 'day' : 'month');
  const serviceAgg = await serviceRequestRepository.aggregateMetrics({
    manufacturerId: scope.manufacturerId,
    serviceCenterId: scope.serviceCenterId,
    fromDate: range.fromDate,
    toDate: range.toDate,
    granularity,
  });

  return {
    scope: { role: scope.role, scopeType: scope.scopeType },
    dateFilter: {
      preset: range.preset,
      fromDate: range.fromDate ? range.fromDate.toISOString() : null,
      toDate: range.toDate ? range.toDate.toISOString() : null,
      granularity,
    },
    metrics: {
      assignedCases: serviceAgg.assignedCases,
      pendingAcceptance: serviceAgg.pendingAcceptance,
      activeRepairs: serviceAgg.activeRepairs,
      completedRepairs: serviceAgg.completedRepairs,
      declinedCount: serviceAgg.declinedCount,
      avgTurnaroundHours: serviceAgg.avgTurnaroundHours,
      avgTurnaroundDays: serviceAgg.avgTurnaroundDays,
      completedSampleSize: serviceAgg.completedSampleSize,
    },
    assignmentCounts: serviceAgg.assignmentCounts,
    repairStatusCounts: serviceAgg.repairStatusCounts,
    resolutionCounts: serviceAgg.resolutionCounts,
    trends: serviceAgg.trends,
    recentServiceRequests: serviceAgg.recentServiceRequests.map(summarizeServiceRow),
    definitions: METRIC_DEFINITIONS,
  };
}

async function getBusinessesAnalytics(actor, query) {
  if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Platform business analytics are restricted to Super Admin');
  }
  const range = resolveAnalyticsDateRange(query);
  const [bizSummary, userSummary] = await Promise.all([
    businessRepository.aggregateSummary({ fromDate: range.fromDate, toDate: range.toDate }),
    userRepository.aggregateSummary({ fromDate: range.fromDate, toDate: range.toDate }),
  ]);
  return {
    dateFilter: {
      preset: range.preset,
      fromDate: range.fromDate ? range.fromDate.toISOString() : null,
      toDate: range.toDate ? range.toDate.toISOString() : null,
    },
    businesses: bizSummary,
    users: userSummary,
  };
}

module.exports = {
  getRoleScopedAnalytics,
  getTrends,
  getClaimsAnalytics,
  getRegistrationsAnalytics,
  getServicesAnalytics,
  getBusinessesAnalytics,
  METRIC_DEFINITIONS,
};
