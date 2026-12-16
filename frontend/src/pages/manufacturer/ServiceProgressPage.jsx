import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Table } from '../../components/ui/Table';
import { ErrorState } from '../../components/ui/States';
import { serviceRequestsApi } from '../../api/serviceRequests.api';
import { useAuth } from '../../context/AuthContext';

export function ServiceProgressPage() {
  const { activeBusiness } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [assignmentStatus, setAssignmentStatus] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await serviceRequestsApi.list({ search, assignmentStatus, limit: 30 });
      setRequests(res.data?.serviceRequests || []);
    } catch (err) {
      setError(err.message || 'Unable to load service progress records.');
    } finally {
      setLoading(false);
    }
  }, [search, assignmentStatus, activeBusiness?.id]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const columns = [
    {
      key: 'claimNumber',
      label: 'Claim Ref',
      render: (row) => (
        <Link
          to={`/manufacturer/claims/${row.claimId}`}
          className="font-mono text-label-md text-secondary hover:underline"
        >
          {row.claim?.claimNumber || row.claimId}
        </Link>
      ),
    },
    {
      key: 'serviceCenter',
      label: 'Service Center',
      render: (row) => (
        <div>
          <p className="font-title text-title-sm text-on-surface">
            {row.serviceCenter?.name || 'Service Center'}
          </p>
          <p className="font-body text-body-sm text-on-surface-muted">
            {row.product?.name} · SN: {row.serialNumber || '—'}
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
      label: 'Repair Progress',
      render: (row) => (
        <Badge tone={getToneForStatus(row.repairStatus)}>{row.repairStatus}</Badge>
      ),
    },
    {
      key: 'confirmation',
      label: 'Confirmation',
      render: (row) =>
        row.awaitingManufacturerConfirmation && row.claim?.status !== 'Resolved' && row.claim?.status !== 'Closed' ? (
          <Badge tone="warning">Confirmation Needed</Badge>
        ) : (
          <span className="font-body text-body-sm text-on-surface-muted">
            {row.resolutionType || 'In progress'}
          </span>
        ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => (
        <Link to={`/manufacturer/claims/${row.claimId}`}>
          <Button variant="outline" size="sm">Review Case</Button>
        </Link>
      ),
    },
  ];

  return (
    <AppShell breadcrumb="Service Progress" searchQuery={search} onSearchChange={setSearch}>
      <div className="space-y-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              Service Progress & Assignments
            </h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              Monitor authorized service center diagnostics, declines, repair updates, and final service reports.
            </p>
          </div>
          <Link to="/manufacturer/claims">
            <Button variant="outline" size="sm">Back to Claims Queue</Button>
          </Link>
        </div>

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <Input
              id="mfg-sr-search"
              label="Search Service Requests"
              icon="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Claim # or diagnosis..."
            />
            <Select
              id="mfg-sr-status"
              label="Assignment Status"
              value={assignmentStatus}
              onChange={(e) => setAssignmentStatus(e.target.value)}
              options={[
                { value: '', label: 'All Assignment Statuses' },
                { value: 'Assigned', label: 'Assigned' },
                { value: 'Accepted', label: 'Accepted' },
                { value: 'Declined', label: 'Declined' },
                { value: 'Completed', label: 'Completed' },
              ]}
            />
          </div>
        </Card>

        {error ? (
          <ErrorState message={error} onRetry={loadRequests} />
        ) : (
          <Table
            columns={columns}
            rows={requests}
            loading={loading}
            emptyTitle="No service center assignments yet"
            emptyDescription="Approve a claim in the Claims Queue and assign it to an authorized service center."
          />
        )}
      </div>
    </AppShell>
  );
}
