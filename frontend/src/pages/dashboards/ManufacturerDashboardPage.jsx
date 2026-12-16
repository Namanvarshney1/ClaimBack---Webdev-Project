import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { businessesApi } from '../../api/businesses.api';
import { productsApi } from '../../api/products.api';
import { warrantiesApi } from '../../api/warranties.api';
import { registrationsApi } from '../../api/registrations.api';
import { claimsApi } from '../../api/claims.api';
import { serviceRequestsApi } from '../../api/serviceRequests.api';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';

const PENDING_REVIEW_STATUSES = ['Submitted', 'Under Review', 'More Information Required'];
const APPROVED_ACTIVE_STATUSES = [
  'Approved',
  'Service Assigned',
  'Inspection In Progress',
  'Repair In Progress',
];
const IN_SERVICE_STATUSES = [
  'Service Assigned',
  'Inspection In Progress',
  'Repair In Progress',
];
const RESOLVED_STATUSES = ['Resolved', 'Closed'];

export function ManufacturerDashboardPage() {
  const { activeBusiness } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [workspaceMeta, setWorkspaceMeta] = useState({
    members: 0,
    relationships: 0,
    products: 0,
    policies: 0,
    registrations: 0,
  });
  const [claims, setClaims] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [partnerRels, setPartnerRels] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadWorkspaceMeta() {
      if (!activeBusiness?.id) return;
      setLoadError('');
      try {
        const [membersRes, relRes, prodRes, polRes, regRes, claimRes, srRes] = await Promise.all([
          businessesApi.listMembers(activeBusiness.id),
          businessesApi.listRelationships(activeBusiness.id),
          productsApi.list({ limit: 50 }),
          warrantiesApi.listPolicies({ limit: 50 }),
          registrationsApi.list({ limit: 50 }),
          claimsApi.listClaims({ limit: 50 }),
          serviceRequestsApi.list({ limit: 50 }),
        ]);
        if (active) {
          const rels = relRes.data?.relationships || [];
          setWorkspaceMeta({
            members: membersRes.data?.members?.length || 0,
            relationships: rels.length,
            products: prodRes.data?.pagination?.total || 0,
            policies: polRes.data?.pagination?.total || 0,
            registrations: regRes.data?.pagination?.total || 0,
          });
          setPartnerRels(rels);
          setClaims(claimRes.data?.claims || []);
          setServiceRequests(srRes.data?.serviceRequests || []);
        }
      } catch (err) {
        if (active) {
          setLoadError(err.message || 'Unable to load manufacturer overview metrics.');
        }
      }
    }
    loadWorkspaceMeta();
    return () => {
      active = false;
    };
  }, [activeBusiness?.id]);

  const pendingClaimsCount = claims.filter((c) => PENDING_REVIEW_STATUSES.includes(c.status)).length;
  const approvedOrActiveCount = claims.filter((c) => APPROVED_ACTIVE_STATUSES.includes(c.status)).length;
  const inServiceCount = claims.filter((c) => IN_SERVICE_STATUSES.includes(c.status)).length;
  const resolvedCount = claims.filter((c) => RESOLVED_STATUSES.includes(c.status)).length;
  const rejectedCount = claims.filter((c) => c.status === 'Rejected').length;
  const manualReviewCount = claims.filter(
    (c) => c.eligibilityResult === 'Requires Manual Review' && PENDING_REVIEW_STATUSES.includes(c.status)
  ).length;

  const decidedTotal = approvedOrActiveCount + resolvedCount + rejectedCount;
  const approvalRate =
    decidedTotal > 0 ? Math.round(((approvedOrActiveCount + resolvedCount) / decidedTotal) * 100) : 0;

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return claims;
    return claims.filter(
      (c) =>
        (c.claimNumber || '').toLowerCase().includes(q) ||
        (c.customer?.fullName || '').toLowerCase().includes(q) ||
        (c.product?.name || '').toLowerCase().includes(q)
    );
  }, [claims, searchQuery]);

  const productPerf = useMemo(() => {
    const counts = new Map();
    for (const c of claims) {
      const name = c.product?.name || 'Other Product';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
    const maxCount = Math.max(1, ...entries.map((e) => e.count));
    return entries.map((e, idx) => ({
      ...e,
      width: `${Math.round((e.count / maxCount) * 100)}%`,
      color: idx % 2 === 0 ? 'bg-primary' : 'bg-secondary',
    }));
  }, [claims]);

  const serviceCenterRows = useMemo(() => {
    const scRels = partnerRels.filter(
      (r) => r.relationshipType === 'Manufacturer-ServiceCenter' && r.targetBusiness
    );
    return scRels.map((r) => {
      const sc = r.targetBusiness;
      const scReqs = serviceRequests.filter((sr) => sr.serviceCenterId === sc.id);
      const activeCount = scReqs.filter((sr) =>
        ['Assigned', 'Accepted'].includes(sr.assignmentStatus) &&
        !['Repair Completed', 'Replacement Recommended', 'Unable to Repair'].includes(sr.repairStatus)
      ).length;
      const doneCount = scReqs.filter(
        (sr) =>
          sr.assignmentStatus === 'Completed' ||
          ['Repair Completed', 'Replacement Recommended', 'Unable to Repair'].includes(sr.repairStatus)
      ).length;
      return {
        id: sc.id,
        name: sc.name,
        location: sc.address?.city ? `${sc.address.city}, ${sc.address.state || sc.country}` : sc.country,
        active: activeCount,
        done: doneCount,
        status: r.status,
      };
    });
  }, [partnerRels, serviceRequests]);

  // Real category breakdown percentages from live claims
  const categoryBreakdown = useMemo(() => {
    if (claims.length === 0) return 'No claim volume recorded yet';
    const counts = new Map();
    for (const c of claims) {
      counts.set(c.issueCategory || 'Other', (counts.get(c.issueCategory || 'Other') || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([cat, count]) => `${cat} ${Math.round((count / claims.length) * 100)}%`)
      .join(' · ');
  }, [claims]);

  const overviewBars = useMemo(() => {
    const total = Math.max(1, claims.length);
    return [
      { label: 'Review', count: pendingClaimsCount, height: `${Math.max(12, Math.round((pendingClaimsCount / total) * 100))}%`, color: 'bg-warning' },
      { label: 'Approved', count: approvedOrActiveCount, height: `${Math.max(12, Math.round((approvedOrActiveCount / total) * 100))}%`, color: 'bg-primary' },
      { label: 'In Service', count: inServiceCount, height: `${Math.max(12, Math.round((inServiceCount / total) * 100))}%`, color: 'bg-secondary' },
      { label: 'Resolved', count: resolvedCount, height: `${Math.max(12, Math.round((resolvedCount / total) * 100))}%`, color: 'bg-success' },
      { label: 'Rejected', count: rejectedCount, height: `${Math.max(12, Math.round((rejectedCount / total) * 100))}%`, color: 'bg-error/85' },
    ];
  }, [claims.length, pendingClaimsCount, approvedOrActiveCount, inServiceCount, resolvedCount, rejectedCount]);

  return (
    <AppShell
      breadcrumb="Manufacturer Overview"
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {/* Page Header & Quick Actions */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Manufacturer Overview
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Monitor products, warranty performance and customer claims.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button onClick={() => navigate('/manufacturer/catalog')}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add Product</span>
          </Button>
          <Button variant="secondary" onClick={() => navigate('/manufacturer/policies')}>
            Create Warranty Policy
          </Button>
          <Button variant="outline" onClick={() => navigate('/manufacturer/claims')}>
            Review Pending Claims
          </Button>
          <Button
            variant="outline"
            className="text-on-surface-muted hover:text-on-surface"
            onClick={() => navigate('/workspace')}
          >
            Manage Workspace &amp; Partners
          </Button>
        </div>
      </section>

      {/* Active Workspace Foundation Strip */}
      {loadError && <Alert tone="error">{loadError}</Alert>}
      {activeBusiness && (
        <section className="bg-surface-sidebar border border-outline rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-md">
            <div className="flex items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-muted">Active Tenant:</span>
              <span className="font-title text-title-sm text-on-surface">{activeBusiness.name}</span>
            </div>
            <Badge tone={getToneForStatus(activeBusiness.status)}>{activeBusiness.status}</Badge>
            <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
              {workspaceMeta.members} workspace member{workspaceMeta.members === 1 ? '' : 's'}
            </span>
            <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
              {workspaceMeta.relationships} partner relationship{workspaceMeta.relationships === 1 ? '' : 's'}
            </span>
          </div>
          <Link
            to="/workspace"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            Configure workspace &amp; team →
          </Link>
        </section>
      )}

      {/* 5 KPI Cards */}
      <section
        aria-label="Manufacturer KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-stretch"
      >
        <article className="bg-surface-card border border-outline rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs h-full">
          <span className="font-label text-label-md text-on-surface-muted">Total Products</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {workspaceMeta.products}
            </span>
            <span className="font-label text-label-sm text-success">
              {workspaceMeta.policies} active policies
            </span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs h-full">
          <span className="font-label text-label-md text-on-surface-muted">
            Registered Products
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {workspaceMeta.registrations}
            </span>
            <span className="font-label text-label-sm text-success">Live registrations</span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs h-full">
          <span className="font-label text-label-md text-on-surface-muted">Pending Claims</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-headline-lg text-warning tabular-nums">
              {pendingClaimsCount}
            </span>
            <span className="font-label text-label-sm text-on-surface-muted">
              {manualReviewCount} manual review
            </span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs h-full">
          <span className="font-label text-label-md text-on-surface-muted">Approved &amp; Active</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {approvedOrActiveCount + resolvedCount}
            </span>
            <span className="font-label text-label-sm text-success">
              {approvalRate}% approval rate
            </span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs h-full">
          <span className="font-label text-label-md text-on-surface-muted">Service Requests</span>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {serviceRequests.length}
            </span>
            <span className="font-label text-label-sm text-secondary">
              {inServiceCount} active in repair
            </span>
          </div>
        </article>
      </section>

      {/* Section A & B: Claims Overview + Product Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* A. Claims Overview */}
        <article className="lg:col-span-7 bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Claims Overview</h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Live pipeline distribution across {claims.length} workspace claim{claims.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex items-center gap-gutter-md">
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
                <span className="w-2.5 h-2.5 rounded-sm bg-success" aria-hidden="true" />
                <span>Resolved ({resolvedCount})</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-muted">
                <span className="w-2.5 h-2.5 rounded-sm bg-error" aria-hidden="true" />
                <span>Rejected ({rejectedCount})</span>
              </span>
            </div>
          </header>

          {/* Bar Chart: Live Status Distribution */}
          <div className="grid grid-cols-5 gap-gutter-md items-end h-44 pt-gutter-md border-b border-outline-subtle pb-gutter-sm">
            {overviewBars.map((bar) => (
              <div key={bar.label} className="flex flex-col items-center gap-gutter-xs h-full justify-end">
                <span className="font-mono text-label-sm text-on-surface tabular-nums">
                  {bar.count}
                </span>
                <div className="w-full max-w-[36px] flex flex-col justify-end h-28">
                  <div
                    className={`w-full rounded-t-sm ${bar.color}`}
                    style={{ height: bar.height }}
                  />
                </div>
                <span className="font-label text-label-sm text-on-surface-muted text-center">
                  {bar.label}
                </span>
              </div>
            ))}
          </div>

          {/* Status Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm pt-gutter-xs">
            <div>
              <p className="font-label text-label-sm text-on-surface-muted">Pending Review</p>
              <p className="font-title text-title-md text-warning tabular-nums">{pendingClaimsCount}</p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-muted">In Service</p>
              <p className="font-title text-title-md text-secondary tabular-nums">{inServiceCount}</p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-muted">Resolved / Closed</p>
              <p className="font-title text-title-md text-success tabular-nums">{resolvedCount}</p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-muted">Rejected</p>
              <p className="font-title text-title-md text-error tabular-nums">{rejectedCount}</p>
            </div>
          </div>
        </article>

        {/* B. Product Performance */}
        <article className="lg:col-span-5 bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header>
            <h2 className="font-headline text-headline-sm text-on-surface">Product Performance</h2>
            <p className="font-body text-body-sm text-on-surface-muted">
              Claim volume across catalog products
            </p>
          </header>

          {productPerf.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-muted py-gutter-lg">
              No claims filed against your catalog yet.
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {productPerf.map((item) => (
                <div key={item.name} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-body text-body-sm text-on-surface truncate">{item.name}</span>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0">
                      {item.count} claim{item.count === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-sidebar overflow-hidden">
                    <div className={`h-full rounded-full ${item.color}`} style={{ width: item.width }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          <footer className="pt-gutter-sm border-t border-outline-subtle flex items-center justify-between text-body-sm">
            <span className="font-body text-body-sm text-on-surface-muted truncate">
              {categoryBreakdown}
            </span>
          </footer>
        </article>
      </section>

      {/* Section C & D: Recent Claims + Service Center Performance */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* C. Recent Claims */}
        <div className="xl:col-span-7 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Recent Claims</h2>
            <Link
              to="/manufacturer/claims"
              className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              Open review queue
            </Link>
          </div>
          <div className="bg-surface-card border border-outline rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-sidebar border-b border-outline">
                  <tr>
                    <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                      Claim ID
                    </th>
                    <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                      Customer
                    </th>
                    <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                      Product
                    </th>
                    <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                      Status
                    </th>
                    <th scope="col" className="px-gutter-sm py-gutter-sm text-right font-label text-label-md text-on-surface-muted">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-subtle">
                  {filteredClaims.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
                        No claims matching current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredClaims.slice(0, 5).map((claim) => (
                      <tr
                        key={claim.id}
                        className="hover:bg-surface-elevated/50 transition-colors duration-state-change"
                      >
                        <td className="px-gutter-sm py-gutter-sm">
                          <Link
                            to={`/manufacturer/claims/${claim.id}`}
                            className="font-mono text-mono-sm text-secondary tabular-nums hover:underline"
                          >
                            {claim.claimNumber}
                          </Link>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm">
                          <span className="font-body text-body-sm text-on-surface">
                            {claim.customer?.fullName || 'Customer'}
                          </span>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm">
                          <span className="font-body text-body-sm text-on-surface-muted">
                            {claim.product?.name || 'Product'}
                          </span>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm">
                          <Badge tone={getToneForStatus(claim.status)} showDot={false}>
                            {claim.status}
                          </Badge>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm text-right">
                          <Link
                            to={`/manufacturer/claims/${claim.id}`}
                            className="px-gutter-sm py-1 rounded text-secondary hover:bg-surface-elevated font-label text-label-md"
                          >
                            Review
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* D. Service Center Performance */}
        <div className="xl:col-span-5 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Authorized Service Centers
            </h2>
            <Link
              to="/manufacturer/service-centers"
              className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              Service Progress →
            </Link>
          </div>
          <div className="bg-surface-card border border-outline rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-sidebar border-b border-outline">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-muted">
                      Service Center
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-muted">
                      Active
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-muted">
                      Done
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-muted">
                      Link
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-subtle">
                  {serviceCenterRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
                        No authorized service centers configured yet.
                      </td>
                    </tr>
                  ) : (
                    serviceCenterRows.map((sc) => (
                      <tr
                        key={sc.id}
                        className="hover:bg-surface-elevated/50 transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-sm">
                          <p className="font-body text-body-sm text-on-surface">{sc.name}</p>
                          <p className="font-label text-label-sm text-on-surface-muted">
                            {sc.location}
                          </p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <span className="font-body text-body-sm text-on-surface tabular-nums">
                            {sc.active}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <span className="font-body text-body-sm text-on-surface tabular-nums">
                            {sc.done}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <Badge tone={getToneForStatus(sc.status)} showDot={false}>
                            {sc.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
