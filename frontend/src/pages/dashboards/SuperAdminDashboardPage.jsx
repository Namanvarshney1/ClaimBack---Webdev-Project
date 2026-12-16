import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { businessesApi } from '../../api/businesses.api';
import { usersApi } from '../../api/users.api';
import { apiRequest } from '../../api/client';
import { ROLE_LABELS } from '../../config/navigation';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/States';

export function SuperAdminDashboardPage() {
  const [businesses, setBusinesses] = useState([]);
  const [users, setUsers] = useState([]);
  const [totals, setTotals] = useState({ businesses: 0, users: 0 });
  const [runtimeInfo, setRuntimeInfo] = useState({ dataStore: 'mongodb', status: 'Ready' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadPlatformSummary() {
    setLoading(true);
    setError('');
    try {
      const [bizRes, usrRes, healthRes] = await Promise.all([
        businessesApi.list({ limit: 50 }),
        usersApi.listUsers({ limit: 50 }),
        apiRequest('/health').catch(() => null),
      ]);
      const loadedBiz = bizRes.data?.businesses || [];
      const loadedUsers = usrRes.data?.users || [];
      setBusinesses(loadedBiz);
      setUsers(loadedUsers);
      setTotals({
        businesses: bizRes.data?.pagination?.total ?? loadedBiz.length,
        users: usrRes.data?.pagination?.total ?? loadedUsers.length,
      });
      if (healthRes?.data) {
        setRuntimeInfo({
          dataStore: healthRes.data.dataStore || (healthRes.data.mongodbEnabled ? 'mongodb' : 'memory'),
          status: healthRes.data.status === 'ok' ? 'Operational' : 'Ready',
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to load platform overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlatformSummary();
  }, []);

  const activeBusinesses = businesses.filter((b) => b.status === 'Active').length;
  const pendingBusinesses = businesses.filter((b) => b.status === 'Pending Verification').length;
  const activeUsers = users.filter((u) => u.accountStatus === 'Active').length;

  return (
    <AppShell breadcrumb="Platform Dashboard">
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Platform Administration
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Monitor multi-tenant business workspaces, user accounts, and platform governance.
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          <Link to="/admin/businesses">
            <Button>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                domain
              </span>
              <span>Manage Businesses</span>
            </Button>
          </Link>
          <Link to="/admin/users">
            <Button variant="secondary">Manage Users</Button>
          </Link>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadPlatformSummary} />}

      {/* Live KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Total Businesses</p>
          <div className="mt-gutter-xs flex items-baseline justify-between">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {totals.businesses}
            </p>
            <span className="font-label text-label-sm text-success">
              {activeBusinesses} active
            </span>
          </div>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Pending Verification</p>
          <div className="mt-gutter-xs flex items-baseline justify-between">
            <p className="font-display text-display-lg text-warning tabular-nums">
              {pendingBusinesses}
            </p>
            <span className="font-label text-label-sm text-on-surface-muted">Awaiting review</span>
          </div>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Platform Users</p>
          <div className="mt-gutter-xs flex items-baseline justify-between">
            <p className="font-display text-display-lg text-on-surface tabular-nums">
              {totals.users}
            </p>
            <span className="font-label text-label-sm text-success">{activeUsers} active</span>
          </div>
        </Card>

        <Card padding="p-gutter-md">
          <p className="font-label text-label-md text-on-surface-muted">Storage Mode</p>
          <div className="mt-gutter-sm flex items-center justify-between">
            <span className="font-headline text-headline-sm text-on-surface">
              {runtimeInfo.dataStore === 'mongodb' ? 'MongoDB Atlas' : 'In-Memory'}
            </span>
            <Badge tone="success">{runtimeInfo.status}</Badge>
          </div>
        </Card>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        <div className="xl:col-span-6 flex flex-col gap-gutter-sm">
          <CardHeader
            title="Registered Businesses"
            action={
              <Link
                to="/admin/businesses"
                className="font-label text-label-md text-secondary hover:text-on-surface"
              >
                View all →
              </Link>
            }
          />
          <Table
            loading={loading}
            rows={businesses.slice(0, 5)}
            columns={[
              {
                key: 'name',
                label: 'Business',
                render: (b) => (
                  <div>
                    <p className="font-title text-title-sm text-on-surface">{b.name}</p>
                    <p className="font-body text-body-sm text-on-surface-muted">{b.email}</p>
                  </div>
                ),
              },
              { key: 'businessType', label: 'Type' },
              {
                key: 'status',
                label: 'Status',
                align: 'right',
                render: (b) => <Badge tone={getToneForStatus(b.status)}>{b.status}</Badge>,
              },
            ]}
          />
        </div>

        <div className="xl:col-span-6 flex flex-col gap-gutter-sm">
          <CardHeader
            title="Platform Users"
            action={
              <Link
                to="/admin/users"
                className="font-label text-label-md text-secondary hover:text-on-surface"
              >
                View all →
              </Link>
            }
          />
          <Table
            loading={loading}
            rows={users.slice(0, 5)}
            columns={[
              {
                key: 'fullName',
                label: 'User',
                render: (u) => (
                  <div>
                    <p className="font-title text-title-sm text-on-surface">{u.fullName}</p>
                    <p className="font-body text-body-sm text-on-surface-muted">{u.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                label: 'Role',
                render: (u) => (
                  <span className="font-label text-label-sm text-secondary">
                    {ROLE_LABELS[u.role] || u.role}
                  </span>
                ),
              },
              {
                key: 'accountStatus',
                label: 'Status',
                align: 'right',
                render: (u) => (
                  <Badge tone={getToneForStatus(u.accountStatus)}>{u.accountStatus}</Badge>
                ),
              },
            ]}
          />
        </div>
      </section>
    </AppShell>
  );
}
