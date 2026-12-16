import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { productsApi } from '../../api/products.api';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { ErrorState } from '../../components/ui/States';
import { ProductFormModal } from './ProductFormModal';
import { useAuth } from '../../context/AuthContext';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive' },
  { value: 'Discontinued', label: 'Discontinued' },
];

const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'All categories' },
  { value: 'Laptops', label: 'Laptops' },
  { value: 'Smartphones', label: 'Smartphones' },
  { value: 'Tablets', label: 'Tablets' },
  { value: 'Monitors', label: 'Monitors' },
  { value: 'Computer accessories', label: 'Computer accessories' },
  { value: 'Electronic peripherals', label: 'Electronic peripherals' },
];

export function ProductCatalogPage() {
  const { activeBusiness } = useAuth();
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  async function loadCatalog() {
    setLoading(true);
    setError('');
    try {
      const res = await productsApi.list({ search, category, status, page, limit: 10 });
      setProducts(res.data?.products || []);
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load product catalog.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCatalog();
  }, [search, category, status, page, activeBusiness?.id]);

  async function handleStatusChange(productId, nextStatus) {
    try {
      await productsApi.updateStatus(productId, nextStatus);
      await loadCatalog();
    } catch (err) {
      setError(err.message || 'Unable to update product status.');
    }
  }

  return (
    <AppShell breadcrumb="Product Catalog" searchQuery={search} onSearchChange={(v) => { setPage(1); setSearch(v); }}>
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Product Catalog
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Manage hardware models, serial validation rules, and catalog visibility.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <ExportCsvButton
            resource="products"
            params={{ search, category, status }}
          />
          <Button
            onClick={() => {
              setEditingProduct(null);
              setModalOpen(true);
            }}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add Product</span>
          </Button>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <Input
          id="catalog-search"
          label="Search catalog"
          icon="search"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Name, brand, or model number..."
        />
        <Select
          id="catalog-category"
          label="Category"
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          options={CATEGORY_FILTER_OPTIONS}
        />
        <Select
          id="catalog-status"
          label="Status"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          options={STATUS_FILTER_OPTIONS}
        />
      </section>

      {error && <ErrorState message={error} onRetry={loadCatalog} />}

      <Table
        loading={loading}
        rows={products}
        emptyTitle="No products in your catalog"
        emptyDescription="Add your first product model to configure warranty policies and enable customer registration."
        columns={[
          {
            key: 'name',
            label: 'Product',
            render: (p) => (
              <div>
                <Link
                  to={`/manufacturer/products/${p.id}`}
                  className="font-title text-title-sm text-on-surface hover:text-secondary transition-colors"
                >
                  {p.name}
                </Link>
                <p className="font-body text-body-sm text-on-surface-muted">
                  {p.brand} · {p.category}
                </p>
              </div>
            ),
          },
          {
            key: 'modelNumber',
            label: 'Model Number',
            render: (p) => (
              <span className="font-mono text-mono-sm text-secondary tabular-nums">
                {p.modelNumber}
              </span>
            ),
          },
          {
            key: 'visibility',
            label: 'Visibility',
            render: (p) => (
              <span className="font-body text-body-sm text-on-surface-muted">
                {p.isVisible ? 'Visible' : 'Hidden'}
              </span>
            ),
          },
          {
            key: 'status',
            label: 'Status',
            render: (p) => (
              <Select
                aria-label={`Status for ${p.name}`}
                value={p.status}
                onChange={(e) => handleStatusChange(p.id, e.target.value)}
                options={STATUS_FILTER_OPTIONS.filter((o) => o.value !== '')}
                className="py-1 text-body-sm"
              />
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (p) => (
              <div className="inline-flex items-center gap-gutter-xs">
                <Link to={`/manufacturer/products/${p.id}`}>
                  <Button variant="ghost" size="sm">
                    Details
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingProduct(p);
                    setModalOpen(true);
                  }}
                >
                  Edit
                </Button>
              </div>
            ),
          },
        ]}
      />

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-gutter-sm">
          <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex gap-gutter-sm">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <ProductFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialProduct={editingProduct}
        onSaved={() => loadCatalog()}
      />
    </AppShell>
  );
}
