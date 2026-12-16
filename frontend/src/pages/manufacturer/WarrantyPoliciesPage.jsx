import { useEffect, useState } from 'react';
import { warrantiesApi } from '../../api/warranties.api';
import { productsApi } from '../../api/products.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { ErrorState } from '../../components/ui/States';
import { PolicyFormModal } from './PolicyFormModal';
import { useAuth } from '../../context/AuthContext';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

const POLICY_STATUS_OPTIONS = [
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive' },
  { value: 'Retired', label: 'Retired' },
];

export function WarrantyPoliciesPage() {
  const { activeBusiness } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [detailPolicy, setDetailPolicy] = useState(null);

  async function loadPolicies() {
    setLoading(true);
    setError('');
    try {
      const [polRes, prodRes] = await Promise.all([
        warrantiesApi.listPolicies({ search, limit: 50 }),
        productsApi.list({ limit: 100 }),
      ]);
      setPolicies(polRes.data?.policies || []);
      setProducts(prodRes.data?.products || []);
    } catch (err) {
      setError(err.message || 'Unable to load warranty policies.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPolicies();
  }, [search, activeBusiness?.id]);

  async function handleStatusChange(policyId, status) {
    try {
      await warrantiesApi.updatePolicyStatus(policyId, status);
      await loadPolicies();
    } catch (err) {
      setError(err.message || 'Unable to update policy status.');
    }
  }

  return (
    <AppShell breadcrumb="Warranty Policies" searchQuery={search} onSearchChange={setSearch}>
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Warranty Policies
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Configure versioned coverage durations, exclusions, and product associations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <ExportCsvButton
            resource="policies"
            params={{ search }}
          />
          <Button
            onClick={() => {
              setEditingPolicy(null);
              setFormOpen(true);
            }}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Create Warranty Policy</span>
          </Button>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadPolicies} />}

      <Table
        loading={loading}
        rows={policies}
        emptyTitle="No warranty policies created"
        emptyDescription="Create an active warranty policy so customers can register your products."
        columns={[
          {
            key: 'policyCode',
            label: 'Code & Version',
            render: (pol) => (
              <div className="flex items-center gap-gutter-xs">
                <span className="font-mono text-mono-sm text-secondary">{pol.policyCode}</span>
                <Badge tone="neutral" showDot={false}>
                  v{pol.policyVersion}
                </Badge>
              </div>
            ),
          },
          {
            key: 'name',
            label: 'Policy Name',
            render: (pol) => (
              <div>
                <p className="font-title text-title-sm text-on-surface">{pol.name}</p>
                <p className="font-body text-body-sm text-on-surface-muted">
                  {pol.productIds?.length || 0} linked products
                  {pol.category ? ` · ${pol.category}` : ''}
                </p>
              </div>
            ),
          },
          {
            key: 'durationMonths',
            label: 'Duration',
            render: (pol) => (
              <span className="tabular-nums text-on-surface">{pol.durationMonths} months</span>
            ),
          },
          {
            key: 'status',
            label: 'Status',
            render: (pol) => (
              <Select
                aria-label={`Status for ${pol.name}`}
                value={pol.status}
                onChange={(e) => handleStatusChange(pol.id, e.target.value)}
                options={POLICY_STATUS_OPTIONS}
                className="py-1 text-body-sm"
              />
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (pol) => (
              <div className="inline-flex items-center gap-gutter-xs">
                <Button variant="ghost" size="sm" onClick={() => setDetailPolicy(pol)}>
                  View
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingPolicy(pol);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </Button>
              </div>
            ),
          },
        ]}
      />

      <PolicyFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialPolicy={editingPolicy}
        products={products}
        onSaved={() => loadPolicies()}
      />

      <Modal
        open={Boolean(detailPolicy)}
        onClose={() => setDetailPolicy(null)}
        title={detailPolicy?.name}
        subtitle={
          detailPolicy
            ? `${detailPolicy.policyCode} · Version ${detailPolicy.policyVersion} · ${detailPolicy.status}`
            : ''
        }
        maxWidth="max-w-xl"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setDetailPolicy(null)}>
            Close
          </Button>
        }
      >
        {detailPolicy && (
          <div className="flex flex-col gap-gutter-md text-body-sm">
            <div className="grid grid-cols-2 gap-gutter-md">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Duration</p>
                <p className="text-on-surface tabular-nums">{detailPolicy.durationMonths} months</p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Effective Window</p>
                <p className="text-on-surface tabular-nums">
                  {formatUtcDate(detailPolicy.effectiveFrom)} →{' '}
                  {detailPolicy.effectiveUntil
                    ? formatUtcDate(detailPolicy.effectiveUntil)
                    : 'Ongoing'}
                </p>
              </div>
            </div>

            <div>
              <p className="font-title text-title-sm text-on-surface mb-1">Coverage Tiers</p>
              <ul className="flex flex-col gap-1">
                {(detailPolicy.coverage || []).map((c, idx) => (
                  <li
                    key={idx}
                    className="flex justify-between px-gutter-sm py-1 rounded bg-surface-sidebar border border-outline"
                  >
                    <span className="text-on-surface">{c.component}</span>
                    <span className="font-mono text-mono-sm text-secondary tabular-nums">
                      {c.durationMonths} months
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-title text-title-sm text-on-surface mb-1">Exclusions</p>
              {(detailPolicy.exclusions || []).length === 0 ? (
                <p className="text-on-surface-muted">None listed.</p>
              ) : (
                <ul className="list-disc pl-5 text-on-surface-muted flex flex-col gap-0.5">
                  {detailPolicy.exclusions.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="font-title text-title-sm text-on-surface mb-1">Terms &amp; Conditions</p>
              <p className="text-on-surface-muted">{detailPolicy.terms}</p>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
