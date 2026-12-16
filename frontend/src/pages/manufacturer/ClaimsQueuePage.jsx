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
import { claimsApi } from '../../api/claims.api';
import { useAuth } from '../../context/AuthContext';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

const CLAIM_STATUS_OPTIONS = [
  '',
  'Submitted',
  'Under Review',
  'More Information Required',
  'Approved',
  'Rejected',
  'On Hold',
  'Service Assigned',
  'Inspection In Progress',
  'Repair In Progress',
  'Resolved',
  'Closed',
  'Cancelled',
];

const ISSUE_CATEGORIES = [
  '',
  'Display / Screen',
  'Battery / Power',
  'Audio / Microphone',
  'Hardware Malfunction',
  'Connectivity / Ports',
  'Accessory Defect',
  'Other',
];

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ClaimsQueuePage({
  breadcrumb = 'Claims Queue',
  title = 'Manufacturer Claims Queue',
  subtitle = 'Review submitted warranty claims, inspect eligibility determinations, and assign service centers.',
  detailBasePath = '/manufacturer/claims',
}) {
  const { activeBusiness } = useAuth();
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [issueCategory, setIssueCategory] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const loadClaims = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await claimsApi.listClaims({
        search,
        status,
        issueCategory,
        sortOrder,
        page,
        limit: 12,
      });
      setClaims(res.data?.claims || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load claims queue.');
    } finally {
      setLoading(false);
    }
  }, [search, status, issueCategory, sortOrder, page, activeBusiness?.id]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const columns = [
    {
      key: 'claimNumber',
      label: 'Claim Ref',
      render: (row) => (
        <Link
          to={`${detailBasePath}/${row.id}`}
          className="font-mono text-label-md text-secondary hover:underline"
        >
          {row.claimNumber}
        </Link>
      ),
    },
    {
      key: 'customer',
      label: 'Customer & Product',
      render: (row) => (
        <div>
          <p className="font-title text-title-sm text-on-surface">
            {row.product?.name || 'Product'}
          </p>
          <p className="font-body text-body-sm text-on-surface-muted">
            {row.customer?.fullName || 'Customer'} · SN: {row.registration?.serialNumber || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'issueCategory',
      label: 'Category & Eligibility',
      render: (row) => (
        <div className="space-y-1">
          <p className="font-body text-body-sm text-on-surface">{row.issueCategory}</p>
          <Badge tone={getToneForStatus(row.eligibilityResult)}>{row.eligibilityResult}</Badge>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Claim Status',
      render: (row) => <Badge tone={getToneForStatus(row.status)}>{row.status}</Badge>,
    },
    {
      key: 'assignedServiceCenter',
      label: 'Service Center',
      render: (row) => (
        <span className="font-body text-body-sm text-on-surface-muted">
          {row.assignedServiceCenter?.name || 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'submittedAt',
      label: 'Submitted',
      render: (row) => (
        <span className="font-mono text-label-sm text-on-surface-muted">
          {formatDate(row.submittedAt || row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => (
        <Link to={`${detailBasePath}/${row.id}`}>
          <Button variant="outline" size="sm">Open Case</Button>
        </Link>
      ),
    },
  ];

  return (
    <AppShell
      breadcrumb={breadcrumb}
      searchQuery={search}
      onSearchChange={(v) => { setSearch(v); setPage(1); }}
    >
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">{title}</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">{subtitle}</p>
          </div>
          <ExportCsvButton
            resource="claims"
            params={{ search, status, issueCategory, sortOrder }}
          />
        </div>

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
            <Input
              id="claims-queue-search"
              label="Search"
              icon="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Claim # (CB-...), product, customer..."
            />
            <Select
              id="claims-queue-status"
              label="Status"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              options={CLAIM_STATUS_OPTIONS.map((s) => ({
                value: s,
                label: s || 'All Statuses',
              }))}
            />
            <Select
              id="claims-queue-category"
              label="Issue Category"
              value={issueCategory}
              onChange={(e) => { setIssueCategory(e.target.value); setPage(1); }}
              options={ISSUE_CATEGORIES.map((c) => ({
                value: c,
                label: c || 'All Categories',
              }))}
            />
            <Select
              id="claims-queue-sort"
              label="Sort Order"
              value={sortOrder}
              onChange={(e) => { setSortOrder(e.target.value); setPage(1); }}
              options={[
                { value: 'desc', label: 'Newest First' },
                { value: 'asc', label: 'Oldest First' },
              ]}
            />
          </div>
        </Card>

        {error ? (
          <ErrorState message={error} onRetry={loadClaims} />
        ) : (
          <>
            <div className="hidden md:block">
              <Table
                columns={columns}
                rows={claims}
                loading={loading}
                emptyTitle="No claims found"
                emptyDescription="No claims match the selected filters in this workspace."
              />
            </div>

            <div className="md:hidden space-y-gutter-md">
              {loading && <LoadingState label="Loading claims queue..." />}
              {!loading && claims.length === 0 && (
                <EmptyState
                  title="No claims found"
                  description="No claims match the selected filters in this workspace."
                />
              )}
              {!loading && claims.map((row) => (
                <Card key={row.id}>
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <p className="font-mono text-label-md text-secondary">{row.claimNumber}</p>
                      <p className="font-title text-title-md text-on-surface mt-0.5">
                        {row.product?.name}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-muted">
                        {row.customer?.fullName} · {row.issueCategory}
                      </p>
                    </div>
                    <Badge tone={getToneForStatus(row.status)}>{row.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between pt-gutter-sm mt-gutter-sm border-t border-outline-subtle">
                    <span className="font-mono text-label-sm text-on-surface-muted">
                      {formatDate(row.submittedAt || row.createdAt)}
                    </span>
                    <Link to={`${detailBasePath}/${row.id}`}>
                      <Button variant="outline" size="sm">Open Case</Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-muted">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} claims)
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
