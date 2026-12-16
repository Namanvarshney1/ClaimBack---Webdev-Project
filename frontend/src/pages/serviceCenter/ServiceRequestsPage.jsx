import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Table } from '../../components/ui/Table';
import { ErrorState, LoadingState, EmptyState } from '../../components/ui/States';
import { serviceRequestsApi } from '../../api/serviceRequests.api';
import { useAuth } from '../../context/AuthContext';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ServiceRequestsPage({
  breadcrumb = 'Assigned Requests',
  title = 'Service Center Requests',
  subtitle = 'Accept or decline manufacturer dispatches, record inspections, update repair progress, and submit final reports.',
  initialFilter = '',
}) {
  const { activeBusiness } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [assignmentStatus, setAssignmentStatus] = useState(initialFilter);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await serviceRequestsApi.list({
        search,
        assignmentStatus,
        page,
        limit: 15,
      });
      setRequests(res.data?.serviceRequests || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load assigned service requests.');
    } finally {
      setLoading(false);
    }
  }, [search, assignmentStatus, page, activeBusiness?.id]);

  useEffect(() => {
    setAssignmentStatus(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const columns = [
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
      label: 'Device & Manufacturer',
      render: (row) => (
        <div>
          <p className="font-title text-title-sm text-on-surface">
            {row.product?.name || 'Product'}
          </p>
          <p className="font-body text-body-sm text-on-surface-muted">
            {row.manufacturer?.name} · SN: {row.serialNumber || '—'}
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
      key: 'report',
      label: 'Final Report',
      render: (row) =>
        row.serviceReport ? (
          <Badge tone={row.claim?.status === 'Resolved' || row.claim?.status === 'Closed' ? 'success' : 'warning'}>
            {row.resolutionType}
          </Badge>
        ) : (
          <span className="font-body text-body-sm text-on-surface-muted">Pending</span>
        ),
    },
    {
      key: 'createdAt',
      label: 'Assigned',
      render: (row) => (
        <span className="font-mono text-label-sm text-on-surface-muted">
          {formatDate(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => (
        <Link to={`/service-center/requests/${row.id}`}>
          <Button variant="outline" size="sm">Manage Job</Button>
        </Link>
      ),
    },
  ];

  return (
    <AppShell breadcrumb={breadcrumb} searchQuery={search} onSearchChange={setSearch}>
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">{title}</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">{subtitle}</p>
          </div>
          <ExportCsvButton
            resource="service-requests"
            params={{ search, assignmentStatus }}
          />
        </div>

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <Input
              id="sc-req-search"
              label="Search Jobs"
              icon="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Claim # or diagnosis..."
            />
            <Select
              id="sc-req-status"
              label="Filter by Assignment Status"
              value={assignmentStatus}
              onChange={(e) => setAssignmentStatus(e.target.value)}
              options={[
                { value: '', label: 'All Service Requests' },
                { value: 'Assigned', label: 'Awaiting Response (Assigned)' },
                { value: 'Accepted', label: 'Accepted / Active Jobs' },
                { value: 'Declined', label: 'Declined' },
                { value: 'Completed', label: 'Completed Jobs' },
              ]}
            />
          </div>
        </Card>

        {error ? (
          <ErrorState message={error} onRetry={loadRequests} />
        ) : (
          <>
            <div className="hidden md:block">
              <Table
                columns={columns}
                rows={requests}
                loading={loading}
                emptyTitle="No service requests in this view"
                emptyDescription="Requests assigned by authorized manufacturers will appear here."
              />
            </div>

            <div className="md:hidden space-y-gutter-md">
              {loading && <LoadingState label="Loading service requests..." />}
              {!loading && requests.length === 0 && (
                <EmptyState
                  title="No service requests in this view"
                  description="Requests assigned by authorized manufacturers will appear here."
                />
              )}
              {!loading && requests.map((row) => (
                <Card key={row.id}>
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <p className="font-mono text-label-md text-secondary">
                        {row.claim?.claimNumber || row.claimId}
                      </p>
                      <p className="font-title text-title-md text-on-surface mt-0.5">
                        {row.product?.name}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-muted">
                        {row.manufacturer?.name}
                      </p>
                    </div>
                    <Badge tone={getToneForStatus(row.repairStatus)}>{row.repairStatus}</Badge>
                  </div>
                  <div className="flex items-center justify-between pt-gutter-sm mt-gutter-sm border-t border-outline-subtle">
                    <Badge tone={getToneForStatus(row.assignmentStatus)}>{row.assignmentStatus}</Badge>
                    <Link to={`/service-center/requests/${row.id}`}>
                      <Button variant="outline" size="sm">Manage Job</Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-muted">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} requests)
                </span>
                <div className="flex gap-gutter-xs">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
