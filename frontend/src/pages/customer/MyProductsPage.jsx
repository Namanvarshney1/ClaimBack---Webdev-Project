import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { registrationsApi } from '../../api/registrations.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { DeviceThumbnail } from '../../components/ui/DeviceThumbnail';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

const VERIFICATION_FILTER = [
  { value: '', label: 'All verification statuses' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Verified', label: 'Verified' },
  { value: 'Rejected', label: 'Rejected' },
];

const WARRANTY_FILTER = [
  { value: '', label: 'All warranty statuses' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Active', label: 'Active' },
  { value: 'Expired', label: 'Expired' },
  { value: 'Voided', label: 'Voided' },
];

export function MyProductsPage() {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
  const [warrantyStatus, setWarrantyStatus] = useState('');

  async function loadMyProducts() {
    setLoading(true);
    setError('');
    try {
      const res = await registrationsApi.myProducts({
        search,
        verificationStatus,
        warrantyStatus,
        limit: 50,
      });
      setRegistrations(res.data?.registrations || []);
    } catch (err) {
      setError(err.message || 'Unable to load your registered products.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMyProducts();
  }, [search, verificationStatus, warrantyStatus]);

  return (
    <AppShell breadcrumb="My Products" searchQuery={search} onSearchChange={setSearch}>
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            My Registered Products
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Track purchase verification, warranty coverage dates, invoices, and Digital Warranty Passes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <ExportCsvButton
            resource="registrations"
            params={{ search, verificationStatus, warrantyStatus }}
          />
          <Link to="/customer/register-product">
            <Button>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_circle
              </span>
              <span>Register New Product</span>
            </Button>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <Input
          id="my-prod-search"
          label="Search products"
          icon="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Registration ref or serial..."
        />
        <Select
          id="my-prod-verif"
          label="Verification status"
          value={verificationStatus}
          onChange={(e) => setVerificationStatus(e.target.value)}
          options={VERIFICATION_FILTER}
        />
        <Select
          id="my-prod-war"
          label="Warranty status"
          value={warrantyStatus}
          onChange={(e) => setWarrantyStatus(e.target.value)}
          options={WARRANTY_FILTER}
        />
      </section>

      {loading && <LoadingState label="Loading your registered products..." />}
      {error && <ErrorState message={error} onRetry={loadMyProducts} />}

      {!loading && !error && registrations.length === 0 && (
        <div className="bg-surface-card border border-outline rounded-md p-gutter-lg">
          <EmptyState
            icon="devices"
            title="No registered products found"
            description="Register a purchased device with your serial number and invoice to generate a Digital Warranty Pass."
            action={
              <Link to="/customer/register-product">
                <Button size="sm">Register Product</Button>
              </Link>
            }
          />
        </div>
      )}

      {!loading && !error && registrations.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
          {registrations.map((reg) => (
            <article
              key={reg.id}
              className="bg-surface-card border border-outline rounded-md overflow-hidden flex flex-col justify-between h-full"
            >
              <div>
                <DeviceThumbnail type={reg.product?.image || 'laptop'} className="w-full h-36" />
                <div className="p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-xs flex-wrap">
                    <span className="font-mono text-mono-sm text-secondary">
                      {reg.registrationRef}
                    </span>
                    <Badge tone={getToneForStatus(reg.warrantyStatus)}>{reg.warrantyStatus}</Badge>
                  </div>

                  <div>
                    <h2 className="font-title text-title-md text-on-surface">
                      {reg.product?.name || 'Registered Product'}
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-muted">
                      {reg.manufacturer?.name} · {reg.product?.modelNumber}
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface-muted mt-0.5">
                      SN: {reg.serialNumber}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-xs border-t border-outline-subtle">
                    <div>
                      <p className="font-label text-label-sm text-on-surface-muted">Purchased</p>
                      <p className="font-body text-body-sm text-on-surface tabular-nums">
                        {formatUtcDate(reg.purchaseDate)}
                      </p>
                    </div>
                    <div>
                      <p className="font-label text-label-sm text-on-surface-muted">Expires</p>
                      <p className="font-body text-body-sm text-on-surface tabular-nums">
                        {formatUtcDate(reg.warrantyExpiryDate)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <footer className="px-gutter-md pb-gutter-md flex items-center gap-gutter-sm">
                <Link to={`/customer/products/${reg.id}`} className="flex-1">
                  <Button variant="secondary" size="sm" className="w-full">
                    Details
                  </Button>
                </Link>
                {reg.hasWarrantyPass && (
                  <Link to={`/customer/warranties/${reg.id}/pass`} className="flex-1">
                    <Button size="sm" className="w-full">
                      Warranty Pass
                    </Button>
                  </Link>
                )}
              </footer>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
