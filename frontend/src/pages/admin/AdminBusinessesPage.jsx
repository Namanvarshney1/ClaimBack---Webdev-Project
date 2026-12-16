import { useEffect, useState } from 'react';
import { businessesApi } from '../../api/businesses.api';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { Alert } from '../../components/ui/Alert';
import { ErrorState } from '../../components/ui/States';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Active', label: 'Active' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Suspended', label: 'Suspended' },
  { value: 'Deactivated', label: 'Deactivated' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'Manufacturer', label: 'Manufacturer' },
  { value: 'Retailer', label: 'Retailer' },
  { value: 'Service Center', label: 'Service Center' },
];

export function AdminBusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [status, setStatus] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    businessType: 'Manufacturer',
    email: '',
    phone: '',
    country: 'United States',
    status: 'Active',
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  async function loadBusinesses() {
    setLoading(true);
    setError('');
    try {
      const res = await businessesApi.list({ search, businessType, status, limit: 50 });
      setBusinesses(res.data?.businesses || []);
    } catch (err) {
      setError(err.message || 'Unable to load businesses.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBusinesses();
  }, [search, businessType, status]);

  async function handleStatusChange(id, nextStatus) {
    try {
      await businessesApi.updateStatus(id, nextStatus);
      await loadBusinesses();
    } catch (err) {
      setError(err.message || 'Unable to update business status.');
    }
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setCreateError('');
    if (createForm.name.trim().length < 2) {
      setCreateError('Business name must be at least 2 characters.');
      return;
    }
    if (!createForm.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email.trim())) {
      setCreateError('Please enter a valid business email address.');
      return;
    }
    setCreating(true);
    try {
      await businessesApi.create(createForm);
      setCreateOpen(false);
      setCreateForm({
        name: '',
        businessType: 'Manufacturer',
        email: '',
        phone: '',
        country: 'United States',
        status: 'Active',
      });
      await loadBusinesses();
    } catch (err) {
      setCreateError(err.errors?.[0]?.message || err.message || 'Unable to create business.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppShell breadcrumb="Businesses" searchQuery={search} onSearchChange={setSearch}>
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Business Workspaces
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Provision, verify, suspend, or activate multi-tenant business accounts.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Create Business</span>
        </Button>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <Input
          id="admin-biz-search"
          label="Search businesses"
          icon="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name, email, or country..."
        />
        <Select
          id="admin-biz-type"
          label="Business type"
          value={businessType}
          onChange={(e) => setBusinessType(e.target.value)}
          options={TYPE_OPTIONS}
        />
        <Select
          id="admin-biz-status"
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={STATUS_OPTIONS}
        />
      </section>

      {error && <ErrorState message={error} onRetry={loadBusinesses} />}

      <Table
        loading={loading}
        rows={businesses}
        emptyTitle="No matching businesses"
        emptyDescription="Adjust your filters or create a new business workspace."
        columns={[
          {
            key: 'name',
            label: 'Business',
            render: (b) => (
              <div>
                <p className="font-title text-title-sm text-on-surface">{b.name}</p>
                <p className="font-mono text-mono-sm text-on-surface-muted">{b.id}</p>
              </div>
            ),
          },
          { key: 'businessType', label: 'Type' },
          { key: 'email', label: 'Email' },
          {
            key: 'status',
            label: 'Status',
            render: (b) => <Badge tone={getToneForStatus(b.status)}>{b.status}</Badge>,
          },
          {
            key: 'actions',
            label: 'Governance',
            align: 'right',
            render: (b) => (
              <Select
                aria-label={`Change status for ${b.name}`}
                value={b.status}
                onChange={(e) => handleStatusChange(b.id, e.target.value)}
                options={STATUS_OPTIONS.filter((o) => o.value !== '')}
                className="py-1 text-body-sm"
              />
            ),
          },
        ]}
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Business Workspace"
        subtitle="Register a new Manufacturer, Retailer, or Service Center tenant."
      >
        <form onSubmit={handleCreateSubmit} className="flex flex-col gap-gutter-md">
          <Input
            id="create-biz-name"
            label="Business name"
            value={createForm.name}
            onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Horizon Optics Ltd."
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <Select
              id="create-biz-type"
              label="Business type"
              value={createForm.businessType}
              onChange={(e) => setCreateForm((p) => ({ ...p, businessType: e.target.value }))}
              options={TYPE_OPTIONS.filter((o) => o.value !== '')}
            />
            <Select
              id="create-biz-status"
              label="Initial status"
              value={createForm.status}
              onChange={(e) => setCreateForm((p) => ({ ...p, status: e.target.value }))}
              options={STATUS_OPTIONS.filter((o) => o.value !== '')}
            />
          </div>
          <Input
            id="create-biz-email"
            label="Business email"
            type="email"
            value={createForm.email}
            onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="ops@company.com"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <Input
              id="create-biz-phone"
              label="Contact phone"
              value={createForm.phone}
              onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
            />
            <Input
              id="create-biz-country"
              label="Country"
              value={createForm.country}
              onChange={(e) => setCreateForm((p) => ({ ...p, country: e.target.value }))}
            />
          </div>
          {createError && <Alert tone="error">{createError}</Alert>}
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create business
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
