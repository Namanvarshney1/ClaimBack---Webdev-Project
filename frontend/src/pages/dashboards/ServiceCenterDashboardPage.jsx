import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { businessesApi } from '../../api/businesses.api';
import { serviceRequestsApi } from '../../api/serviceRequests.api';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/States';

export function ServiceCenterDashboardPage() {
  const { activeBusiness, user } = useAuth();
  const [members, setMembers] = useState([]);
  const [relationships, setRelationships] = useState([]);
  const [requests, setRequests] = useState([]);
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
      const [mRes, rRes, srRes] = await Promise.all([
        businessesApi.listMembers(activeBusiness.id),
        businessesApi.listRelationships(activeBusiness.id),
        serviceRequestsApi.list({ limit: 25 }),
      ]);
      setMembers(mRes.data?.members || []);
      setRelationships(rRes.data?.relationships || []);
      setRequests(srRes.data?.serviceRequests || []);
    } catch (err) {
      setError(err.message || 'Unable to load service center workspace data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [activeBusiness?.id]);

  const activeJobsCount = requests.filter(
    (sr) =>
      ['Assigned', 'Accepted'].includes(sr.assignmentStatus) &&
      sr.claim?.status !== 'Resolved' &&
      sr.claim?.status !== 'Closed'
  ).length;

  return (
    <AppShell breadcrumb="Service Center Dashboard">
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Service Center Operations
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Signed in as {user?.fullName} · Manage assigned warranty repairs, inspections, and service reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          <Link to="/service-center/requests">
            <Button>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                assignment
              </span>
              <span>Open Service Requests</span>
            </Button>
          </Link>
          <Link to="/workspace">
            <Button variant="secondary">Manage Team &amp; Profile</Button>
          </Link>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadData} />}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Center Status</p>
          <div className="mt-gutter-sm flex items-center justify-between">
            <span className="font-headline text-headline-md text-on-surface">
              {activeBusiness?.status || 'Unassigned'}
            </span>
            {activeBusiness && (
              <Badge tone={getToneForStatus(activeBusiness.status)}>Authorized Hub</Badge>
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
          <p className="font-label text-label-md text-on-surface-muted">Assigned Repairs</p>
          <div className="mt-gutter-xs flex items-baseline justify-between">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {activeJobsCount}
            </p>
            <Link
              to="/service-center/requests"
              className="font-label text-label-sm text-secondary hover:text-on-surface"
            >
              Open queue →
            </Link>
          </div>
        </Card>
      </section>

      <section className="flex flex-col gap-gutter-sm">
        <CardHeader
          title="Recent Service Requests"
          subtitle="Assigned warranty inspection and repair dispatches."
          action={
            <Link to="/service-center/requests">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          }
        />
        <Table
          loading={loading}
          rows={requests.slice(0, 5)}
          emptyTitle="No service assignments yet"
          emptyDescription="New claims dispatched by authorized manufacturers will appear here."
          columns={[
            {
              key: 'claimNumber',
              label: 'Claim Ref',
              render: (row) => (
                <Link
                  to={`/service-center/requests/${row.id}`}
                  className="font-mono text-label-md text-secondary hover:underline"
                >
                  {row.claim?.claimNumber || row.claimId}
                </Link>
              ),
            },
            {
              key: 'product',
              label: 'Product',
              render: (row) => (
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    {row.product?.name || 'Product'}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {row.manufacturer?.name}
                  </p>
                </div>
              ),
            },
            {
              key: 'assignmentStatus',
              label: 'Assignment',
              render: (row) => (
                <Badge tone={getToneForStatus(row.assignmentStatus)}>{row.assignmentStatus}</Badge>
              ),
            },
            {
              key: 'repairStatus',
              label: 'Repair Stage',
              render: (row) => (
                <Badge tone={getToneForStatus(row.repairStatus)}>{row.repairStatus}</Badge>
              ),
            },
            {
              key: 'actions',
              label: 'Action',
              align: 'right',
              render: (row) => (
                <Link to={`/service-center/requests/${row.id}`}>
                  <Button variant="outline" size="sm">Manage</Button>
                </Link>
              ),
            },
          ]}
        />
      </section>

      <section className="flex flex-col gap-gutter-sm">
        <CardHeader
          title="Manufacturer Service Authorizations"
          subtitle="Active warranty repair authorizations linked to your service center."
        />
        <Table
          loading={loading}
          rows={relationships}
          emptyTitle="No manufacturer authorizations yet"
          emptyDescription="Authorized manufacturer partners appear here once connected."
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
            { key: 'relationshipType', label: 'Authorization Scope' },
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
