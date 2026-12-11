import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { productsApi } from '../../api/products.api';
import { warrantiesApi } from '../../api/warranties.api';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DeviceThumbnail } from '../../components/ui/DeviceThumbnail';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { ProductFormModal } from './ProductFormModal';

export function ProductDetailsPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  async function loadDetails() {
    setLoading(true);
    setError('');
    try {
      const [prodRes, polRes] = await Promise.all([
        productsApi.getById(id),
        warrantiesApi.listPolicies({ limit: 50 }),
      ]);
      const prod = prodRes.data.product;
      setProduct(prod);
      const matchingPolicies = (polRes.data?.policies || []).filter(
        (p) =>
          p.productIds?.includes(prod.id) ||
          (p.category && p.category.toLowerCase() === prod.category.toLowerCase())
      );
      setPolicies(matchingPolicies);
    } catch (err) {
      setError(err.message || 'Unable to load product details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [id]);

  return (
    <AppShell breadcrumb={product ? product.name : 'Product Details'}>
      <div className="flex items-center justify-between gap-gutter-md flex-wrap">
        <Link
          to="/manufacturer/catalog"
          className="font-label text-label-md text-secondary hover:text-on-surface"
        >
          ← Back to Product Catalog
        </Link>
        {product && (
          <Button variant="secondary" onClick={() => setEditOpen(true)}>
            Edit Product
          </Button>
        )}
      </div>

      {loading && <LoadingState label="Loading product details..." />}
      {error && <ErrorState message={error} onRetry={loadDetails} />}

      {!loading && !error && product && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <Card className="lg:col-span-8 flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row gap-gutter-lg items-start">
              <DeviceThumbnail
                type={product.image}
                className="w-full sm:w-44 h-36 rounded border border-outline shrink-0"
              />
              <div className="flex-1 flex flex-col gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <span className="font-mono text-mono-sm text-secondary">{product.modelNumber}</span>
                  <Badge tone={getToneForStatus(product.status)}>{product.status}</Badge>
                  <Badge tone="neutral" showDot={false}>
                    {product.isVisible ? 'Visible' : 'Hidden'}
                  </Badge>
                </div>
                <h1 className="font-headline text-headline-lg text-on-surface">{product.name}</h1>
                <p className="font-body text-body-md text-on-surface-muted">{product.description}</p>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Brand: <span className="text-on-surface">{product.brand}</span> · Category:{' '}
                  <span className="text-on-surface">{product.category}</span>
                </p>
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-subtle grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <h2 className="font-title text-title-sm text-on-surface mb-gutter-xs">
                  Specifications
                </h2>
                {Object.keys(product.specifications || {}).length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No specifications recorded.
                  </p>
                ) : (
                  <dl className="flex flex-col gap-1">
                    {Object.entries(product.specifications).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-gutter-sm text-body-sm">
                        <dt className="text-on-surface-muted">{k}</dt>
                        <dd className="text-on-surface">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div>
                <h2 className="font-title text-title-sm text-on-surface mb-gutter-xs">
                  Serial Number Rules
                </h2>
                <dl className="flex flex-col gap-1 text-body-sm">
                  <div className="flex justify-between gap-gutter-sm">
                    <dt className="text-on-surface-muted">Required</dt>
                    <dd className="text-on-surface">
                      {product.serialNumberRules?.required !== false ? 'Yes' : 'No'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-gutter-sm">
                    <dt className="text-on-surface-muted">Uniqueness Scope</dt>
                    <dd className="font-mono text-mono-sm text-on-surface">
                      {product.serialNumberRules?.uniquenessScope}
                    </dd>
                  </div>
                  {product.serialNumberRules?.exampleFormat && (
                    <div className="flex justify-between gap-gutter-sm">
                      <dt className="text-on-surface-muted">Example</dt>
                      <dd className="font-mono text-mono-sm text-secondary">
                        {product.serialNumberRules.exampleFormat}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-4 flex flex-col gap-gutter-md">
            <CardHeader
              title="Associated Policies"
              subtitle="Warranty policies applicable to this model."
              action={
                <Link
                  to="/manufacturer/policies"
                  className="font-label text-label-sm text-secondary hover:text-on-surface"
                >
                  Manage →
                </Link>
              }
            />
            {policies.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-muted">
                No warranty policy currently matches this product.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {policies.map((pol) => (
                  <li
                    key={pol.id}
                    className="p-gutter-sm rounded bg-surface-sidebar border border-outline flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-secondary">{pol.policyCode}</span>
                      <Badge tone={getToneForStatus(pol.status)}>{pol.status}</Badge>
                    </div>
                    <p className="font-title text-title-sm text-on-surface">{pol.name}</p>
                    <p className="font-body text-body-sm text-on-surface-muted tabular-nums">
                      {pol.durationMonths} months · v{pol.policyVersion}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <ProductFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initialProduct={product}
        onSaved={() => loadDetails()}
      />
    </AppShell>
  );
}
