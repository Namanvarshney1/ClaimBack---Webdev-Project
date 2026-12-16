import { useEffect, useState } from 'react';
import { productsApi } from '../../api/products.api';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';

export function RetailerCatalogPage() {
  const { activeBusiness } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  async function loadCatalog() {
    setLoading(true);
    setError('');
    try {
      const res = await productsApi.list({ search, limit: 50 });
      setProducts(res.data?.products || []);
    } catch (err) {
      setError(err.message || 'Unable to load authorized products.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCatalog();
  }, [search, activeBusiness?.id]);

  return (
    <AppShell breadcrumb="Authorized Product Catalog" searchQuery={search} onSearchChange={setSearch}>
      <section>
        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
          Authorized Product Catalog
        </h1>
        <p className="font-body text-body-md text-on-surface-muted mt-1">
          Active hardware products from manufacturers that have authorized your retailer workspace.
        </p>
      </section>

      <div className="max-w-md">
        <Input
          id="retailer-cat-search"
          label="Search authorized products"
          icon="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name, model, or category..."
        />
      </div>

      {error && <ErrorState message={error} onRetry={loadCatalog} />}

      <Table
        loading={loading}
        rows={products}
        emptyTitle="No authorized products available"
        emptyDescription="Products appear once a manufacturer authorizes your retailer workspace."
        columns={[
          {
            key: 'name',
            label: 'Product',
            render: (p) => (
              <div>
                <p className="font-title text-title-sm text-on-surface">{p.name}</p>
                <p className="font-body text-body-sm text-on-surface-muted">{p.brand}</p>
              </div>
            ),
          },
          {
            key: 'manufacturer',
            label: 'Manufacturer',
            render: (p) => <span className="text-on-surface">{p.manufacturer?.name || '—'}</span>,
          },
          {
            key: 'modelNumber',
            label: 'Model Number',
            render: (p) => <span className="font-mono text-mono-sm text-secondary">{p.modelNumber}</span>,
          },
          { key: 'category', label: 'Category' },
          {
            key: 'status',
            label: 'Status',
            align: 'right',
            render: (p) => <Badge tone={getToneForStatus(p.status)}>{p.status}</Badge>,
          },
        ]}
      />
    </AppShell>
  );
}
