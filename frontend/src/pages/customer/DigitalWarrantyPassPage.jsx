import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { registrationsApi } from '../../api/registrations.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingState } from '../../components/ui/States';

export function DigitalWarrantyPassPage() {
  const { id } = useParams();
  const [pass, setPass] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadPass() {
    setLoading(true);
    setError('');
    try {
      const res = await registrationsApi.getWarrantyCard(id);
      setPass(res.data.warrantyPass);
    } catch (err) {
      setError(err.message || 'Unable to load Digital Warranty Pass.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPass();
  }, [id]);

  return (
    <AppShell breadcrumb="Digital Warranty Pass">
      <div className="flex items-center justify-between gap-gutter-md flex-wrap print:hidden">
        <Link
          to={`/customer/products/${id}`}
          className="font-label text-label-md text-secondary hover:text-on-surface"
        >
          ← Back to Registration Details
        </Link>
        {pass && (
          <div className="flex flex-wrap gap-gutter-sm">
            <Link to={pass.verificationPath} target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>Open Public Verification</span>
              </Button>
            </Link>
            <Button size="sm" onClick={() => window.print()}>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                print
              </span>
              <span>Print / Save Pass</span>
            </Button>
          </div>
        )}
      </div>

      {loading && <LoadingState label="Generating Digital Warranty Pass..." />}
      {error && <ErrorState message={error} onRetry={loadPass} />}

      {!loading && !error && pass && (
        <section className="max-w-3xl mx-auto w-full bg-surface-card border border-outline rounded-lg overflow-hidden">
          {/* Pass Header */}
          <header className="bg-surface-sidebar border-b border-outline px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <div className="w-9 h-9 rounded bg-primary-container border border-outline flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  verified_user
                </span>
              </div>
              <div>
                <p className="font-headline text-title-lg text-on-surface">ClaimBack</p>
                <p className="font-label text-label-sm text-on-surface-muted">
                  Digital Warranty Pass
                </p>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm text-secondary">{pass.registrationRef}</span>
              <Badge tone={getToneForStatus(pass.warrantyStatus)}>{pass.warrantyStatus}</Badge>
            </div>
          </header>

          {/* Pass Body */}
          <div className="p-gutter-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center">
            <div className="md:col-span-8 flex flex-col gap-gutter-md">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted uppercase tracking-wider">
                  {pass.manufacturerName}
                </p>
                <h1 className="font-display text-headline-lg text-on-surface mt-0.5">
                  {pass.productName}
                </h1>
                <p className="font-body text-body-md text-on-surface-muted">
                  Model <span className="font-mono text-mono-sm text-on-surface">{pass.modelNumber}</span>
                  {' · '}
                  Serial <span className="font-mono text-mono-sm text-on-surface">{pass.serialNumber}</span>
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-sm border-t border-outline-subtle text-body-sm">
                <div>
                  <p className="font-label text-label-sm text-on-surface-muted">Purchase Date</p>
                  <p className="text-on-surface tabular-nums">{formatUtcDate(pass.purchaseDate)}</p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-on-surface-muted">Registered</p>
                  <p className="text-on-surface tabular-nums">
                    {formatUtcDate(pass.registrationDate)}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-on-surface-muted">Coverage Start</p>
                  <p className="text-on-surface tabular-nums">
                    {formatUtcDate(pass.warrantyStartDate)}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-on-surface-muted">Expires</p>
                  <p className="text-secondary tabular-nums font-medium">
                    {formatUtcDate(pass.warrantyExpiryDate)}
                  </p>
                </div>
              </div>

              {/* Coverage Breakdown */}
              <div className="pt-gutter-sm border-t border-outline-subtle flex flex-col gap-gutter-xs">
                <p className="font-title text-title-sm text-on-surface">
                  Coverage Summary · {pass.policySummary?.policyName} (v
                  {pass.policySummary?.policyVersion})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                  {(pass.policySummary?.coverage || []).map((c, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between px-gutter-sm py-1 rounded bg-surface-sidebar border border-outline text-body-sm"
                    >
                      <span className="text-on-surface">{c.component}</span>
                      <span className="font-mono text-mono-sm text-secondary tabular-nums">
                        {c.durationMonths}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* QR Code Block */}
            <div className="md:col-span-4 flex flex-col items-center justify-center p-gutter-md rounded bg-surface-sidebar border border-outline gap-gutter-sm">
              <div
                className="p-2 rounded bg-[#E8EDE5] border border-outline"
                aria-label="Warranty verification QR code"
                dangerouslySetInnerHTML={{ __html: pass.qrCodeSvg }}
              />
              <p className="font-label text-label-sm text-on-surface-muted text-center">
                Scan to verify warranty status publicly
              </p>
              <p className="font-mono text-mono-sm text-secondary break-all text-center">
                {pass.maskedSerialNumber}
              </p>
            </div>
          </div>

          <footer className="bg-surface-sidebar/60 border-t border-outline px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm text-label-sm text-on-surface-muted">
            <span>Public verification hides personal contact details and private invoices.</span>
            <span className="font-mono text-mono-sm">{pass.policySummary?.policyCode}</span>
          </footer>
        </section>
      )}
    </AppShell>
  );
}
