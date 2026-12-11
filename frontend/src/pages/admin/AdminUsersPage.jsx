import { useEffect, useState } from 'react';
import { usersApi } from '../../api/users.api';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS } from '../../config/navigation';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { ErrorState } from '../../components/ui/States';

const ROLE_FILTER_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'customer', label: 'Customer' },
  { value: 'manufacturer', label: 'Manufacturer' },
  { value: 'retailer', label: 'Retailer' },
  { value: 'service_center', label: 'Service Center' },
  { value: 'super_admin', label: 'Super Admin' },
];

const ACCOUNT_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Active', label: 'Active' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Suspended', label: 'Suspended' },
  { value: 'Deactivated', label: 'Deactivated' },
];

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [accountStatus, setAccountStatus] = useState('');

  async function loadUsers() {
    setLoading(true);
    setError('');
    try {
      const res = await usersApi.listUsers({ search, role, accountStatus, limit: 50 });
      setUsers(res.data?.users || []);
    } catch (err) {
      setError(err.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [search, role, accountStatus]);

  async function handleStatusChange(userId, nextStatus) {
    setError('');
    try {
      await usersApi.updateUserStatus(userId, nextStatus);
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Unable to update user status.');
    }
  }

  return (
    <AppShell breadcrumb="Users" searchQuery={search} onSearchChange={setSearch}>
      <section>
        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
          Platform Users
        </h1>
        <p className="font-body text-body-md text-on-surface-muted mt-1">
          Inspect user accounts and enforce account status controls (FR-AUTH-07).
        </p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <Input
          id="admin-user-search"
          label="Search users"
          icon="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or email..."
        />
        <Select
          id="admin-user-role"
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          options={ROLE_FILTER_OPTIONS}
        />
        <Select
          id="admin-user-status"
          label="Account status"
          value={accountStatus}
          onChange={(e) => setAccountStatus(e.target.value)}
          options={ACCOUNT_STATUS_OPTIONS}
        />
      </section>

      {error && <ErrorState message={error} onRetry={loadUsers} />}

      <Table
        loading={loading}
        rows={users}
        emptyTitle="No matching users"
        emptyDescription="Try clearing your search or status filters."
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
            render: (u) => (
              <Badge tone={getToneForStatus(u.accountStatus)}>{u.accountStatus}</Badge>
            ),
          },
          {
            key: 'actions',
            label: 'Account Status Control',
            align: 'right',
            render: (u) =>
              u.id === currentUser?.id ? (
                <span className="font-label text-label-sm text-on-surface-muted">Current Admin</span>
              ) : (
                <Select
                  aria-label={`Change status for ${u.fullName}`}
                  value={u.accountStatus}
                  onChange={(e) => handleStatusChange(u.id, e.target.value)}
                  options={ACCOUNT_STATUS_OPTIONS.filter((o) => o.value !== '')}
                  className="py-1 text-body-sm"
                />
              ),
          },
        ]}
      />
    </AppShell>
  );
}
