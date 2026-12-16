import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { registrationsApi } from '../../api/registrations.api';
import { claimsApi } from '../../api/claims.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { DeviceThumbnail } from '../../components/ui/DeviceThumbnail';
import { Alert } from '../../components/ui/Alert';

const OPEN_CLAIM_STATUSES = [
  'Submitted',
  'Under Review',
  'More Information Required',
  'Approved',
  'On Hold',
  'Service Assigned',
  'Inspection In Progress',
  'Repair In Progress',
];

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [totalRegisteredCount, setTotalRegisteredCount] = useState(0);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      setLoading(true);
      setLoadError('');
      try {
        const [regRes, claimRes] = await Promise.all([
          registrationsApi.myProducts({ limit: 50 }),
          claimsApi.listMyClaims({ limit: 50 }),
        ]);
        if (active) {
          const loadedRegs = regRes.data?.registrations || [];
          setRegistrations(loadedRegs);
          setTotalRegisteredCount(regRes.data?.pagination?.total ?? loadedRegs.length);
          setClaims(claimRes.data?.claims || []);
        }
      } catch (err) {
        if (active) {
          setLoadError(err.message || 'Unable to load customer dashboard summary.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const firstName = (user?.fullName || 'Customer').split(' ')[0];

  const totalRegistered = totalRegisteredCount || registrations.length;
  const activeWarranties = registrations.filter((r) => r.warrantyStatus === 'Active').length;
  const pendingCount = registrations.filter(
    (r) => r.verificationStatus === 'Pending Verification'
  ).length;
  const expiredCount = registrations.filter((r) => r.warrantyStatus === 'Expired').length;
  const activePct = totalRegistered > 0 ? Math.round((activeWarranties / totalRegistered) * 100) : 0;
  const pendingPct = totalRegistered > 0 ? Math.round((pendingCount / totalRegistered) * 100) : 0;

  const openClaims = claims.filter((c) => OPEN_CLAIM_STATUSES.includes(c.status));
  const latestOpenClaim = openClaims[0] || claims[0] || null;

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return claims;
    return claims.filter(
      (c) =>
        (c.claimNumber || '').toLowerCase().includes(q) ||
        (c.product?.name || '').toLowerCase().includes(q) ||
        (c.issueCategory || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
    );
  }, [searchQuery, claims]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registrations;
    return registrations.filter(
      (r) =>
        (r.product?.name || '').toLowerCase().includes(q) ||
        r.serialNumber.toLowerCase().includes(q) ||
        r.registrationRef.toLowerCase().includes(q)
    );
  }, [searchQuery, registrations]);

  return (
    <AppShell
      breadcrumb="Customer Dashboard"
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {/* Welcome Section */}
      {loadError && <Alert tone="error">{loadError}</Alert>}
      <section className="bg-surface-card border border-outline rounded-md p-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <div>
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
              Good morning, {firstName}
            </h1>
            <p className="font-body text-body-lg text-on-surface-muted mt-1">
              Your products, warranties and claims — all in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Button onClick={() => navigate('/customer/register-product')}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_circle
              </span>
              <span>Register New Product</span>
            </Button>
            <Button variant="secondary" onClick={() => navigate('/customer/claims/new')}>
              <span>Submit a Claim</span>
            </Button>
          </div>
        </div>

        {/* Live Claim Spotlight */}
        {latestOpenClaim ? (
          <Link
            to={`/customer/claims/${latestOpenClaim.id}`}
            className="lg:col-span-4 bg-surface-sidebar border border-outline hover:border-secondary rounded p-gutter-md flex items-center gap-gutter-md transition-colors duration-state-change"
          >
            <DeviceThumbnail
              type={latestOpenClaim.product?.image || 'laptop'}
              className="w-24 h-16 rounded border border-outline shrink-0 border-b"
            />
            <div className="min-w-0 flex flex-col gap-1">
              <span className="font-label text-label-sm text-secondary">
                Latest Claim · {latestOpenClaim.status}
              </span>
              <p className="font-mono text-mono-sm text-on-surface tabular-nums">
                {latestOpenClaim.claimNumber}
              </p>
              <p className="font-body text-body-sm text-on-surface-muted truncate">
                {latestOpenClaim.product?.name} · {latestOpenClaim.issueCategory}
              </p>
            </div>
          </Link>
        ) : (
          <div className="lg:col-span-4 bg-surface-sidebar border border-outline rounded p-gutter-md flex items-center gap-gutter-md">
            <DeviceThumbnail
              type="laptop"
              className="w-24 h-16 rounded border border-outline shrink-0 border-b"
            />
            <div className="min-w-0 flex flex-col gap-1">
              <span className="font-label text-label-sm text-secondary">Claims Vault</span>
              <p className="font-title text-title-sm text-on-surface">Ready for Claims</p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Submit a claim anytime on a verified warranty.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* KPI Cards (4-column grid) */}
      <section
        aria-label="Summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-muted">Registered Products</h2>
            <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
              inventory_2
            </span>
          </header>
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {totalRegistered}
            </p>
            <span className="font-label text-label-sm text-on-surface-muted">
              {pendingCount > 0 ? `${pendingCount} pending` : 'All verified'}
            </span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-muted">Active Warranties</h2>
            <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
              verified_user
            </span>
          </header>
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {activeWarranties}
            </p>
            <span className="font-label text-label-sm text-success">{activePct}% covered</span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-muted">Pending Review</h2>
            <span className="material-symbols-outlined text-[18px] text-warning" aria-hidden="true">
              schedule
            </span>
          </header>
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {pendingCount}
            </p>
            <span className="font-label text-label-sm text-warning">Verification</span>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-muted">Open Claims</h2>
            <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
              assignment_late
            </span>
          </header>
          <div className="flex items-center justify-between gap-gutter-sm">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {openClaims.length}
            </p>
            <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
              {claims.length} total
            </span>
          </div>
        </article>
      </section>

      {/* Warranty Overview Section */}
      <section className="bg-surface-card border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">Warranty Overview</h2>
            <p className="font-body text-body-sm text-on-surface-muted">
              Coverage status across {totalRegistered} registered device{totalRegistered === 1 ? '' : 's'}.
            </p>
          </div>
          <div className="flex items-center gap-gutter-md">
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
              <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
              <span className="tabular-nums">Active ({activeWarranties})</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
              <span className="w-2.5 h-2.5 rounded-full bg-warning" aria-hidden="true" />
              <span className="tabular-nums">Pending ({pendingCount})</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-muted">
              <span className="w-2.5 h-2.5 rounded-full bg-error" aria-hidden="true" />
              <span className="tabular-nums">Expired ({expiredCount})</span>
            </span>
          </div>
        </div>

        {/* Proportional Coverage Bar */}
        <div className="w-full h-3 rounded-full bg-surface-sidebar border border-outline overflow-hidden flex">
          <div className="bg-success h-full" style={{ width: `${activePct}%` }} title={`Active Warranties: ${activeWarranties}`} />
          <div className="bg-warning h-full" style={{ width: `${pendingPct}%` }} title={`Pending Verification: ${pendingCount}`} />
        </div>
      </section>

      {/* Recent Claims Table */}
      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-on-surface">Recent Claims</h2>
          <Link
            to="/customer/claims"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            View all claims
          </Link>
        </div>

        <div className="bg-surface-card border border-outline rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-sidebar border-b border-outline">
                <tr>
                  <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-muted">
                    Claim ID
                  </th>
                  <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                    Product
                  </th>
                  <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                    Issue
                  </th>
                  <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                    Submitted
                  </th>
                  <th scope="col" className="px-gutter-sm py-gutter-sm font-label text-label-md text-on-surface-muted">
                    Status
                  </th>
                  <th scope="col" className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-muted">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-subtle">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
                      No claims found.{' '}
                      <Link to="/customer/claims/new" className="text-secondary hover:underline">
                        Submit your first warranty claim →
                      </Link>
                    </td>
                  </tr>
                ) : (
                  filteredClaims.slice(0, 5).map((claim) => (
                    <tr
                      key={claim.id}
                      className="hover:bg-surface-elevated/50 transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                        <Link
                          to={`/customer/claims/${claim.id}`}
                          className="font-mono text-mono-sm text-secondary tabular-nums hover:underline"
                        >
                          {claim.claimNumber}
                        </Link>
                      </td>
                      <td className="px-gutter-sm py-gutter-md whitespace-nowrap">
                        <span className="font-body text-body-sm text-on-surface">
                          {claim.product?.name || 'Product'}
                        </span>
                      </td>
                      <td className="px-gutter-sm py-gutter-md min-w-[180px]">
                        <span className="font-body text-body-sm text-on-surface-muted">
                          {claim.issueCategory}
                        </span>
                      </td>
                      <td className="px-gutter-sm py-gutter-md whitespace-nowrap">
                        <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
                          {formatUtcDate(claim.submittedAt || claim.createdAt)}
                        </span>
                      </td>
                      <td className="px-gutter-sm py-gutter-md">
                        <Badge tone={getToneForStatus(claim.status)}>{claim.status}</Badge>
                      </td>
                      <td className="px-gutter-md py-gutter-md text-right">
                        <Link
                          to={`/customer/claims/${claim.id}`}
                          className="px-gutter-sm py-1 rounded text-secondary hover:bg-surface-elevated transition-colors duration-state-change font-label text-label-sm"
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* My Products Section */}
      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-on-surface">My Products</h2>
          <Link
            to="/customer/products"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            Manage all products
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          {!loading && filteredProducts.length === 0 ? (
            <div className="sm:col-span-2 xl:col-span-4 bg-surface-card border border-outline rounded-md p-gutter-lg text-center">
              <p className="font-title text-title-sm text-on-surface">No registered products found</p>
              <p className="font-body text-body-sm text-on-surface-muted mt-1">
                {searchQuery
                  ? 'Try clearing your search filter or register a new product.'
                  : 'Register a purchased device to activate your Digital Warranty Pass.'}
              </p>
            </div>
          ) : (
            filteredProducts.map((reg) => (
            <article
              key={reg.id}
              className="bg-surface-card border border-outline rounded-md overflow-hidden flex flex-col justify-between h-full"
            >
              <div>
                <DeviceThumbnail type={reg.product?.image || 'laptop'} className="w-full h-36" />
                <div className="p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {reg.product?.modelNumber || reg.registrationRef}
                      </p>
                      <Badge tone={getToneForStatus(reg.warrantyStatus)} showDot={false}>
                        {reg.warrantyStatus}
                      </Badge>
                    </div>
                    <h3 className="font-title text-title-md text-on-surface">
                      {reg.product?.name || 'Registered Product'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-xs border-t border-outline-subtle">
                    <div>
                      <p className="font-label text-label-sm text-on-surface-muted">Purchased</p>
                      <p className="font-body text-body-sm text-on-surface tabular-nums">
                        {formatUtcDate(reg.purchaseDate)}
                      </p>
                    </div>
                    <div>
                      <p className="font-label text-label-sm text-on-surface-muted">Expires</p>
                      <p className="font-body text-body-sm text-on-surface tabular-nums">
                        {formatUtcDate(reg.warrantyExpiryDate)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <footer className="px-gutter-md pb-gutter-md">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      reg.hasWarrantyPass
                        ? `/customer/warranties/${reg.id}/pass`
                        : `/customer/products/${reg.id}`
                    )
                  }
                  className="w-full py-1.5 rounded bg-surface-elevated text-on-surface border border-outline hover:border-secondary transition-colors duration-state-change cursor-pointer font-label text-label-md"
                >
                  {reg.hasWarrantyPass ? 'View Warranty' : 'View Details'}
                </button>
              </footer>
            </article>
            ))
          )}
        </div>
      </section>
    </AppShell>
  );
}
