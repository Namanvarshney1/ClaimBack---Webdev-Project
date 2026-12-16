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

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MyClaimsPage() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const loadClaims = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await claimsApi.listMyClaims({ search, status, page, limit: 10 });
      setClaims(res.data?.claims || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load your claims.');
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const columns = [
    {
      key: 'claimNumber',
      label: 'Claim Ref',
      render: (row) => (
        <Link
          to={`/customer/claims/${row.id}`}
          className="font-mono text-label-md text-secondary hover:underline"
        >
          {row.claimNumber}
        </Link>
      ),
    },
    {
      key: 'product',
      label: 'Product & Manufacturer',
      render: (row) => (
        <div>
          <p className="font-title text-title-sm text-on-surface">{row.product?.name || 'Product'}</p>
          <p className="font-body text-body-sm text-on-surface-muted">
            {row.manufacturer?.name} · SN: {row.registration?.serialNumber || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'issueCategory',
      label: 'Issue',
      render: (row) => (
        <div>
          <p className="font-body text-body-sm text-on-surface">{row.issueCategory}</p>
          <p className="font-label text-label-sm text-on-surface-muted">{row.eligibilityResult}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge tone={getToneForStatus(row.status)}>{row.status}</Badge>,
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
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Link to={`/customer/claims/${row.id}`}>
          <Button variant="outline" size="sm">View Details</Button>
        </Link>
      ),
    },
  ];

  return (
    <AppShell breadcrumb="My Claims" searchQuery={search} onSearchChange={(v) => { setSearch(v); setPage(1); }}>
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">My Warranty Claims</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              Track claim decisions, upload requested evidence, and follow service progress.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <ExportCsvButton
              resource="claims"
              params={{ search, status }}
            />
            <Link to="/customer/claims/new">
              <Button variant="primary">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_task</span>
                <span>Submit New Claim</span>
              </Button>
            </Link>
          </div>
        </div>

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <Input
              id="my-claims-search"
              label="Search Claims"
              icon="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Claim # (CB-2026-...) or description"
            />
            <Select
              id="my-claims-status"
              label="Filter by Status"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              options={CLAIM_STATUS_OPTIONS.map((s) => ({
                value: s,
                label: s || 'All Claim Statuses',
              }))}
            />
            <div className="flex items-end">
              <Button
                variant="outline"
                onClick={() => { setSearch(''); setStatus(''); setPage(1); }}
              >
                Reset Filters
              </Button>
            </div>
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
                emptyTitle="No claims submitted yet"
                emptyDescription="Once you file a warranty claim on a verified registered product, it will appear here."
              />
            </div>

            <div className="md:hidden space-y-gutter-md">
              {loading && <LoadingState label="Loading claims..." />}
              {!loading && claims.length === 0 && (
                <EmptyState
                  title="No claims submitted yet"
                  description="Once you file a warranty claim on a verified registered product, it will appear here."
                />
              )}
              {!loading && claims.map((row) => (
                <Card key={row.id}>
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <p className="font-mono text-label-md text-secondary">{row.claimNumber}</p>
                      <p className="font-title text-title-md text-on-surface mt-0.5">{row.product?.name}</p>
                      <p className="font-body text-body-sm text-on-surface-muted">{row.issueCategory}</p>
                    </div>
                    <Badge tone={getToneForStatus(row.status)}>{row.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between pt-gutter-sm mt-gutter-sm border-t border-outline-subtle">
                    <span className="font-mono text-label-sm text-on-surface-muted">
                      {formatDate(row.submittedAt || row.createdAt)}
                    </span>
                    <Link to={`/customer/claims/${row.id}`}>
                      <Button variant="outline" size="sm">View Details</Button>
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
