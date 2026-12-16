import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '../../components/ui/States';
import { auditLogsApi } from '../../api/auditLogs.api';
import { businessesApi } from '../../api/businesses.api';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';
import { useAuth } from '../../context/AuthContext';

const ENTITY_TYPES = [
  '',
  'AuthSession',
  'User',
  'Business',
  'BusinessMembership',
  'BusinessInvitation',
  'BusinessRelationship',
  'Product',
  'WarrantyPolicy',
  'RegisteredProduct',
  'InvoiceDocument',
  'Claim',
  'NotificationPreference',
  'ScheduledJob',
  'CsvExport',
  'Route',
];

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AuditLogsPage() {
  const { user, activeBusiness } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';

  const [logs, setLogs] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityType, setEntityType] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });

  const [selectedLog, setSelectedLog] = useState(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    businessesApi
      .list({ limit: 50 })
      .then((res) => setBusinesses(res.data?.businesses || []))
      .catch(() => {});
  }, [isSuperAdmin]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditLogsApi.list({
        search,
        action: actionFilter,
        entityType,
        businessId: isSuperAdmin ? businessId : '',
        fromDate,
        toDate,
        sortOrder,
        page,
        limit: 20,
      });
      setLogs(res.data?.auditLogs || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setError(err.errors?.[0]?.message || err.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, entityType, businessId, fromDate, toDate, sortOrder, page, isSuperAdmin, activeBusiness?.id]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    {
      key: 'timestamp',
      label: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-label-sm text-on-surface-muted whitespace-nowrap">
          {formatDateTime(row.timestamp || row.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => (
        <Badge tone={row.action.includes('FAILED') || row.action.includes('DENIED') || row.action.includes('REJECTED') ? 'error' : 'primary'}>
          {row.action}
        </Badge>
      ),
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (row) => (
        <div>
          <p className="font-title text-title-sm text-on-surface">{row.entityType}</p>
          <p className="font-mono text-label-sm text-on-surface-muted truncate max-w-[160px]">
            {row.entityId || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'actor',
      label: 'Actor & Scope',
      render: (row) => (
        <div>
          <p className="font-body text-body-sm text-on-surface">
            {row.actorName} ({row.actorRole})
          </p>
          <p className="font-label text-label-sm text-on-surface-muted">
            {row.businessName || 'Platform / Global'}
          </p>
        </div>
      ),
    },
    {
      key: 'description',
      label: 'Summary',
      render: (row) => (
        <span className="font-body text-body-sm text-on-surface line-clamp-2 max-w-xs">
          {row.description}
        </span>
      ),
    },
    {
      key: 'details',
      label: 'Details',
      align: 'right',
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedLog(row)}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <AppShell breadcrumb="Audit Logs" searchQuery={search} onSearchChange={(v) => { setSearch(v); setPage(1); }}>
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              Immutable Audit Logs
            </h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              {isSuperAdmin
                ? 'Platform-wide chronological audit trail across security, tenant operations, and exports.'
                : 'Workspace-scoped immutable audit trail for authorized actions within your tenant.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge tone="neutral">Read-Only Append Trail</Badge>
            <ExportCsvButton
              resource="audit-logs"
              label="Export Audit CSV"
              params={{
                search,
                action: actionFilter,
                entityType,
                ...(isSuperAdmin && businessId ? { businessId } : {}),
                ...(fromDate ? { fromDate } : {}),
                ...(toDate ? { toDate } : {}),
                sortOrder,
              }}
            />
          </div>
        </div>

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-gutter-md">
            <Input
              id="audit-search"
              label="Search"
              icon="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Action, entity ID, summary..."
            />
            <Input
              id="audit-action"
              label="Action Code"
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
              placeholder="e.g. AUTH_LOGIN_SUCCESS"
            />
            <Select
              id="audit-entity-type"
              label="Entity Type"
              value={entityType}
              onChange={(e) => { setEntityType(e.target.value); setPage(1); }}
              options={ENTITY_TYPES.map((t) => ({ value: t, label: t || 'All Entities' }))}
            />
            {isSuperAdmin && (
              <Select
                id="audit-business"
                label="Business"
                value={businessId}
                onChange={(e) => { setBusinessId(e.target.value); setPage(1); }}
                options={[
                  { value: '', label: 'All Workspaces' },
                  ...businesses.map((b) => ({ value: b.id, label: b.name })),
                ]}
              />
            )}
            <Input
              id="audit-from-date"
              label="From (UTC)"
              type="date"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            />
            <Input
              id="audit-to-date"
              label="To (UTC)"
              type="date"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-md mt-gutter-md border-t border-outline-subtle">
            <Select
              id="audit-sort"
              label="Sort Order"
              value={sortOrder}
              onChange={(e) => { setSortOrder(e.target.value); setPage(1); }}
              options={[
                { value: 'desc', label: 'Newest First' },
                { value: 'asc', label: 'Oldest First' },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('');
                setActionFilter('');
                setEntityType('');
                setBusinessId('');
                setFromDate('');
                setToDate('');
                setSortOrder('desc');
                setPage(1);
              }}
            >
              Reset Filters
            </Button>
          </div>
        </Card>

        {error ? (
          <ErrorState message={error} onRetry={loadLogs} />
        ) : (
          <>
            <div className="hidden md:block">
              <Table
                columns={columns}
                rows={logs}
                loading={loading}
                emptyTitle="No audit entries found"
                emptyDescription="Audit records matching your active filters will appear here."
              />
            </div>

            <div className="md:hidden space-y-gutter-md">
              {loading && <LoadingState label="Loading audit trail..." />}
              {!loading && logs.length === 0 && (
                <EmptyState
                  title="No audit entries found"
                  description="Audit records matching your active filters will appear here."
                />
              )}
              {!loading && logs.map((row) => (
                <Card key={row.id}>
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <Badge tone="primary">{row.action}</Badge>
                      <p className="font-title text-title-sm text-on-surface mt-1">
                        {row.entityType} · {row.actorName}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-muted mt-0.5">
                        {row.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-gutter-sm mt-gutter-sm border-t border-outline-subtle">
                    <span className="font-mono text-label-sm text-on-surface-muted">
                      {formatDateTime(row.timestamp || row.createdAt)}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => setSelectedLog(row)}>
                      Inspect
                    </Button>
                  </div>
                </Card>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-muted">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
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

        <Modal
          open={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title={selectedLog?.action || 'Audit Entry'}
          subtitle={`${selectedLog?.entityType || ''} · ${selectedLog?.entityId || 'N/A'}`}
          maxWidth="max-w-2xl"
          footer={
            <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          }
        >
          {selectedLog && (
            <div className="space-y-gutter-md text-body-sm">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <dt className="font-label text-label-sm text-on-surface-muted">Actor</dt>
                  <dd className="text-on-surface">{selectedLog.actorName} ({selectedLog.actorRole})</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-muted">Timestamp</dt>
                  <dd className="font-mono text-on-surface">{formatDateTime(selectedLog.timestamp || selectedLog.createdAt)}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-muted">Business Scope</dt>
                  <dd className="text-on-surface">{selectedLog.businessName || 'Platform / Global'}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-muted">Request ID</dt>
                  <dd className="font-mono text-on-surface">{selectedLog.requestId || '—'}</dd>
                </div>
              </dl>

              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Description</p>
                <p className="text-on-surface mt-0.5">{selectedLog.description}</p>
              </div>

              {(selectedLog.before || selectedLog.after) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div className="bg-surface-sidebar border border-outline rounded p-gutter-sm">
                    <p className="font-label text-label-sm text-on-surface-muted mb-1">Before</p>
                    <pre className="font-mono text-label-sm text-on-surface overflow-x-auto whitespace-pre-wrap">
                      {selectedLog.before ? JSON.stringify(selectedLog.before, null, 2) : 'null'}
                    </pre>
                  </div>
                  <div className="bg-surface-sidebar border border-outline rounded p-gutter-sm">
                    <p className="font-label text-label-sm text-on-surface-muted mb-1">After</p>
                    <pre className="font-mono text-label-sm text-secondary overflow-x-auto whitespace-pre-wrap">
                      {selectedLog.after ? JSON.stringify(selectedLog.after, null, 2) : 'null'}
                    </pre>
                  </div>
                </div>
              )}

              {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                <div className="bg-surface-sidebar border border-outline rounded p-gutter-sm">
                  <p className="font-label text-label-sm text-on-surface-muted mb-1">Sanitized Metadata</p>
                  <pre className="font-mono text-label-sm text-on-surface-muted overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </Modal>
      </div>
    </AppShell>
  );
}
