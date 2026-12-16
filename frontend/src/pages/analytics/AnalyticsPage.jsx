import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { DateRangeFilter } from '../../components/part4/DateRangeFilter';
import { GroupedTrendBars, HorizontalBarList } from '../../components/part4/AnalyticsCharts';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';
import { analyticsApi } from '../../api/analytics.api';
import { useAuth } from '../../context/AuthContext';

function formatAvgTime(hours, days) {
  if (hours === null || hours === undefined) return 'N/A';
  if (hours < 24) return `${hours}h`;
  return `${days}d (${hours}h)`;
}

function buildRoleKpis(role, summary = {}) {
  if (role === 'customer') {
    return [
      { label: 'Registered Products', value: summary.totalRegisteredProducts ?? 0, note: `${summary.verifiedProducts ?? 0} verified` },
      { label: 'Active Warranties', value: summary.activeWarranties ?? 0, note: `${summary.expiringSoonWarranties ?? 0} expiring ≤30d` },
      { label: 'Expired Warranties', value: summary.expiredWarranties ?? 0, note: `${summary.pendingVerifications ?? 0} pending review` },
      { label: 'Total Claims', value: summary.totalClaims ?? 0, note: `${summary.claimsAwaitingAction ?? 0} awaiting action` },
      { label: 'Approved / Resolved', value: `${summary.approvedClaims ?? 0} / ${summary.resolvedClaims ?? 0}`, note: `${summary.rejectedClaims ?? 0} rejected` },
    ];
  }
  if (role === 'manufacturer') {
    return [
      { label: 'Products / Policies', value: `${summary.totalProducts ?? 0} / ${summary.activeWarrantyPolicies ?? 0}`, note: 'Catalog & active policies' },
      { label: 'Registered Products', value: summary.registeredProducts ?? 0, note: `${summary.verifiedRegistrations ?? 0} verified` },
      { label: 'Claims Received', value: summary.claimsReceived ?? 0, note: `${summary.claimsAwaitingReview ?? 0} awaiting review` },
      { label: 'Approved / Rejected', value: `${summary.approvedClaims ?? 0} / ${summary.rejectedClaims ?? 0}`, note: `${summary.resolvedClaims ?? 0} resolved` },
      { label: 'Avg Resolution Time', value: formatAvgTime(summary.avgResolutionHours, summary.avgResolutionDays), note: 'Submitted → Resolved' },
    ];
  }
  if (role === 'retailer') {
    return [
      { label: 'Purchase Registrations', value: summary.totalPurchaseRegistrations ?? 0, note: 'Linked to retailer' },
      { label: 'Pending Verification', value: summary.pendingPurchaseVerification ?? 0, note: 'Needs point-of-sale check' },
      { label: 'Verified Purchases', value: summary.verifiedPurchases ?? 0, note: `${summary.rejectedRegistrations ?? 0} rejected` },
      { label: 'Associated Claims', value: summary.associatedClaims ?? 0, note: `${summary.openAssociatedClaims ?? 0} open` },
    ];
  }
  if (role === 'service_center') {
    return [
      { label: 'Assigned Cases', value: summary.assignedCases ?? 0, note: `${summary.declinedAssignments ?? 0} declined` },
      { label: 'Pending Acceptance', value: summary.pendingAcceptance ?? 0, note: 'Awaiting SC action' },
      { label: 'Active Repairs', value: summary.activeRepairs ?? 0, note: 'In inspection/repair' },
      { label: 'Completed Repairs', value: summary.completedRepairs ?? 0, note: 'Final report filed' },
      { label: 'Avg Turnaround Time', value: formatAvgTime(summary.avgTurnaroundHours, summary.avgTurnaroundDays), note: 'Accepted → Completed' },
    ];
  }
  // Super Admin
  return [
    { label: 'Businesses (Active / Total)', value: `${summary.activeBusinesses ?? 0} / ${summary.totalBusinesses ?? 0}`, note: `${summary.suspendedBusinesses ?? 0} suspended` },
    { label: 'Platform Users', value: summary.totalUsers ?? 0, note: `${summary.activeUsers ?? 0} active accounts` },
    { label: 'Registered Products', value: summary.totalRegisteredProducts ?? 0, note: `${summary.totalProducts ?? 0} catalog models` },
    { label: 'Total Claims', value: summary.totalClaims ?? 0, note: `${summary.openClaims ?? 0} open · ${summary.resolvedClaims ?? 0} resolved` },
    { label: 'Service Requests', value: summary.serviceRequestsTotal ?? 0, note: `${summary.completedRepairs ?? 0} completed` },
  ];
}

export function AnalyticsPage() {
  const { user, activeBusiness } = useAuth();
  const [preset, setPreset] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedCustom, setAppliedCustom] = useState({ fromDate: '', toDate: '' });
  const [validationError, setValidationError] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    setValidationError('');
    try {
      const params =
        preset === 'custom'
          ? { preset: 'custom', fromDate: appliedCustom.fromDate, toDate: appliedCustom.toDate }
          : { preset };
      const res = await analyticsApi.getOverview(params);
      setData(res.data?.analytics || null);
    } catch (err) {
      setError(err.errors?.[0]?.message || err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [preset, appliedCustom, activeBusiness?.id]);

  useEffect(() => {
    if (preset !== 'custom') {
      loadAnalytics();
    } else if (appliedCustom.fromDate && appliedCustom.toDate) {
      loadAnalytics();
    }
  }, [preset, appliedCustom, loadAnalytics]);

  function handlePresetChange(nextPreset) {
    setValidationError('');
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      setAppliedCustom({ fromDate: '', toDate: '' });
    }
  }

  function handleApplyCustom() {
    if (!fromDate || !toDate) {
      setValidationError('Please select both From Date and To Date for custom ranges.');
      return;
    }
    if (fromDate > toDate) {
      setValidationError('Start date must be on or before End date.');
      return;
    }
    setValidationError('');
    setAppliedCustom({ fromDate, toDate });
  }

  function handleReset() {
    setPreset('all');
    setFromDate('');
    setToDate('');
    setAppliedCustom({ fromDate: '', toDate: '' });
    setValidationError('');
  }

  const kpis = buildRoleKpis(user?.role, data?.summary);
  const recentClaims = data?.recentActivity?.claims || [];
  const recentRegs = data?.recentActivity?.registrations || [];
  const recentServices = data?.recentActivity?.serviceRequests || [];

  return (
    <AppShell breadcrumb="Analytics & Reporting">
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              Analytics &amp; Operational Reporting
            </h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              {activeBusiness?.name
                ? `Scoped metrics for ${activeBusiness.name}`
                : user?.role === 'super_admin'
                  ? 'Platform-wide operational metrics across tenants'
                  : 'Personal warranty & claim activity analytics'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {data?.dateFilter && (
              <Badge tone="primary">
                Range: {data.dateFilter.preset} ({data.dateFilter.timezone})
              </Badge>
            )}
            <ExportCsvButton
              resource="analytics"
              label="Export Analytics CSV"
              params={
                preset === 'custom' && appliedCustom.fromDate && appliedCustom.toDate
                  ? { preset: 'custom', fromDate: appliedCustom.fromDate, toDate: appliedCustom.toDate }
                  : { preset }
              }
            />
          </div>
        </div>

        <DateRangeFilter
          preset={preset}
          fromDate={fromDate}
          toDate={toDate}
          onPresetChange={handlePresetChange}
          onFromDateChange={setFromDate}
          onToDateChange={setToDate}
          onApply={handleApplyCustom}
          onReset={handleReset}
        />

        {validationError && <Alert tone="error">{validationError}</Alert>}
        {loading && <LoadingState label="Computing live analytics..." />}
        {!loading && error && <ErrorState message={error} onRetry={loadAnalytics} />}

        {!loading && !error && data && (
          <>
            {/* KPI Summary Row */}
            <section
              aria-label="Analytics summary KPIs"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md"
            >
              {kpis.map((item) => (
                <Card key={item.label} padding="p-gutter-md">
                  <p className="font-label text-label-md text-on-surface-muted">{item.label}</p>
                  <p className="font-headline text-headline-md text-on-surface tabular-nums mt-gutter-xs">
                    {item.value}
                  </p>
                  <p className="font-body text-body-sm text-secondary mt-0.5">{item.note}</p>
                </Card>
              ))}
            </section>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
              <GroupedTrendBars
                title={user?.role === 'service_center' ? 'Service Case Trends' : 'Claims Volume & Decision Trends'}
                subtitle={
                  user?.role === 'service_center'
                    ? 'Assigned vs. completed and declined service requests'
                    : 'Submitted claims vs. approved and rejected outcomes'
                }
                series={
                  user?.role === 'service_center'
                    ? data.charts?.serviceTrends
                    : data.charts?.claimTrends
                }
                primaryKey={user?.role === 'service_center' ? 'completed' : 'approved'}
                primaryLabel={user?.role === 'service_center' ? 'Completed' : 'Approved'}
                secondaryKey={user?.role === 'service_center' ? 'declined' : 'rejected'}
                secondaryLabel={user?.role === 'service_center' ? 'Declined' : 'Rejected'}
              />

              {user?.role !== 'service_center' && (
                <GroupedTrendBars
                  title="Registration & Verification Trends"
                  subtitle="Registrations submitted vs. verified and rejected purchases"
                  series={data.charts?.registrationTrends}
                  primaryKey="verified"
                  primaryLabel="Verified"
                  secondaryKey="rejected"
                  secondaryLabel="Rejected"
                />
              )}

              <HorizontalBarList
                title={user?.role === 'service_center' ? 'Repair Status Distribution' : 'Claims by Status'}
                counts={
                  user?.role === 'service_center'
                    ? data.charts?.repairsByStatus
                    : data.charts?.claimsByStatus
                }
              />

              {user?.role === 'super_admin' ? (
                <HorizontalBarList
                  title="Businesses by Type"
                  counts={data.summary?.businessByType}
                />
              ) : user?.role === 'service_center' ? (
                <HorizontalBarList
                  title="Service Resolution Outcomes"
                  counts={data.charts?.resolutionsByType}
                />
              ) : (
                <HorizontalBarList
                  title="Claims by Product Category"
                  counts={data.charts?.claimsByProductCategory}
                />
              )}
            </div>

            {/* Recent Activity Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
              <Card title="Recent Claims Activity">
                {recentClaims.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No claims recorded in this range.
                  </p>
                ) : (
                  <div className="divide-y divide-outline-subtle">
                    {recentClaims.slice(0, 5).map((c) => (
                      <div key={c.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                        <div>
                          <p className="font-mono text-label-md text-secondary">{c.claimNumber}</p>
                          <p className="font-body text-body-sm text-on-surface-muted">{c.issueCategory}</p>
                        </div>
                        <Badge tone={getToneForStatus(c.status)}>{c.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card
                title={
                  user?.role === 'service_center'
                    ? 'Recent Service Requests'
                    : 'Recent Registration & Warranty Activity'
                }
              >
                {user?.role === 'service_center' ? (
                  recentServices.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-muted">
                      No service assignments recorded in this range.
                    </p>
                  ) : (
                    <div className="divide-y divide-outline-subtle">
                      {recentServices.slice(0, 5).map((sr) => (
                        <div key={sr.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                          <span className="font-mono text-label-md text-on-surface">{sr.id}</span>
                          <Badge tone={getToneForStatus(sr.repairStatus)}>{sr.repairStatus}</Badge>
                        </div>
                      ))}
                    </div>
                  )
                ) : recentRegs.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No product registrations recorded in this range.
                  </p>
                ) : (
                  <div className="divide-y divide-outline-subtle">
                    {recentRegs.slice(0, 5).map((r) => (
                      <div key={r.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                        <div>
                          <p className="font-mono text-label-md text-on-surface">{r.registrationRef}</p>
                          <p className="font-body text-body-sm text-on-surface-muted">
                            Warranty: {r.warrantyStatus}
                          </p>
                        </div>
                        <Badge tone={getToneForStatus(r.verificationStatus)}>
                          {r.verificationStatus}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Metric Definitions */}
            {data.definitions && (
              <Card title="Calculation & Date Policy" subtitle="Transparent definitions used across these figures">
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm text-body-sm">
                  {Object.entries(data.definitions).map(([key, val]) => (
                    <div key={key}>
                      <dt className="font-mono text-label-sm text-secondary">{key}</dt>
                      <dd className="font-body text-on-surface-muted">{val}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
