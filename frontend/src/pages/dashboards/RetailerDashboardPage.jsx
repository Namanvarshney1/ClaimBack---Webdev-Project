import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { businessesApi } from '../../api/businesses.api';
import { registrationsApi } from '../../api/registrations.api';
import { claimsApi } from '../../api/claims.api';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/States';

export function RetailerDashboardPage() {
  const { activeBusiness, user } = useAuth();
  const [members, setMembers] = useState([]);
  const [relationships, setRelationships] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [relatedClaimsCount, setRelatedClaimsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadData() {
    if (!activeBusiness?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [mRes, rRes, regRes, claimRes] = await Promise.all([
        businessesApi.listMembers(activeBusiness.id),
        businessesApi.listRelationships(activeBusiness.id),
        registrationsApi.list({ limit: 50 }),
        claimsApi.listClaims({ limit: 1 }),
      ]);
      setMembers(mRes.data?.members || []);
      setRelationships(rRes.data?.relationships || []);
      setRegistrations(regRes.data?.registrations || []);
      setRelatedClaimsCount(claimRes.data?.pagination?.total || 0);
    } catch (err) {
      setError(err.message || 'Unable to load retailer workspace data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [activeBusiness?.id]);

  return (
    <AppShell breadcrumb="Retailer Dashboard">
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Retailer Workspace
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Signed in as {user?.fullName} · Manage authorized manufacturer links and team access.
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          <Link to="/workspace">
            <Button>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                groups
              </span>
              <span>Manage Team &amp; Profile</span>
            </Button>
          </Link>
          <Link to="/retailer/claims">
            <Button variant="outline">Related Claims ({relatedClaimsCount})</Button>
          </Link>
          <Link to="/settings/profile">
            <Button variant="secondary">Account Settings</Button>
          </Link>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {/* Part 1 KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Workspace Status</p>
          <div className="mt-gutter-sm flex items-center justify-between">
            <span className="font-headline text-headline-md text-on-surface">
              {activeBusiness?.status || 'Unassigned'}
            </span>
            {activeBusiness && (
              <Badge tone={getToneForStatus(activeBusiness.status)}>{activeBusiness.businessType}</Badge>
            )}
          </div>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Authorized Manufacturers</p>
          <p className="font-display text-display-lg text-on-surface tabular-nums mt-gutter-xs">
            {relationships.filter((r) => r.status === 'Active').length}
          </p>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Active Team Members</p>
          <p className="font-display text-display-lg text-on-surface tabular-nums mt-gutter-xs">
            {members.filter((m) => m.membershipStatus === 'Active').length}
          </p>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Purchase Verifications</p>
          <div className="mt-gutter-xs flex items-baseline justify-between">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {registrations.filter((r) => r.verificationStatus === 'Pending Verification').length}
            </p>
            <Link
              to="/retailer/verifications"
              className="font-label text-label-sm text-secondary hover:text-on-surface"
            >
              Review queue →
            </Link>
          </div>
        </Card>
      </section>

      {/* Authorized Manufacturer Relationships */}
      <section className="flex flex-col gap-gutter-sm">
        <CardHeader
          title="Authorized Manufacturer Relationships"
          subtitle="Businesses that have authorized your retailer workspace for product verification."
        />
        <Table
          loading={loading}
          rows={relationships}
          emptyTitle="No manufacturer authorizations yet"
          emptyDescription="Manufacturers can authorize your retailer workspace from their partner directory."
          columns={[
            {
              key: 'source',
              label: 'Manufacturer',
              render: (row) => (
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    {row.sourceBusiness?.name || row.sourceBusinessId}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {row.sourceBusiness?.email}
                  </p>
                </div>
              ),
            },
            { key: 'relationshipType', label: 'Relationship' },
            {
              key: 'status',
              label: 'Status',
              render: (row) => <Badge tone={getToneForStatus(row.status)}>{row.status}</Badge>,
            },
            {
              key: 'authorizedAt',
              label: 'Authorized',
              align: 'right',
              render: (row) => (
                <span className="tabular-nums text-on-surface-muted">
                  {row.authorizedAt
                    ? new Date(row.authorizedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Pending'}
                </span>
              ),
            },
          ]}
        />
      </section>
    </AppShell>
  );
}
