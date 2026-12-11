import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { registrationsApi } from '../../api/registrations.api';
import { formatUtcDate } from '../../utils/formatDate';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { LoadingState } from '../../components/ui/States';

function getVerificationTone(result) {
  if (result === 'Valid') return 'success';
  if (result === 'Expired') return 'warning';
  return 'error';
}

export function PublicWarrantyVerifyPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function verify() {
      setLoading(true);
      setError('');
      try {
        const res = await registrationsApi.verifyPublicToken(token);
        if (active) setData(res.data.verification);
      } catch (err) {
        if (active) setError(err.message || 'Warranty verification record not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    verify();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between p-gutter-md sm:p-gutter-xl">
      <header className="max-w-2xl w-full mx-auto flex items-center justify-between pb-gutter-md border-b border-outline-subtle">
        <Link to="/login" className="flex items-center gap-gutter-sm">
          <div className="w-8 h-8 rounded bg-primary-container border border-outline flex items-center justify-center text-secondary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              verified_user
            </span>
          </div>
          <div>
            <span className="font-headline text-title-lg text-on-surface block leading-tight">
              ClaimBack
            </span>
            <span className="font-label text-label-sm text-on-surface-muted block">
              Public Warranty Verification
            </span>
          </div>
        </Link>
        <Link
          to="/login"
          className="font-label text-label-md text-secondary hover:text-on-surface transition-colors"
        >
          Sign in →
        </Link>
      </header>

      <main className="max-w-2xl w-full mx-auto my-gutter-xl">
        {loading && <LoadingState label="Verifying digital warranty pass..." />}

        {!loading && error && (
          <Card className="flex flex-col items-center text-center gap-gutter-sm border-error/30">
            <Badge tone="error">Invalid</Badge>
            <h1 className="font-headline text-headline-md text-on-surface">
              Warranty Verification Failed
            </h1>
            <p className="font-body text-body-md text-on-surface-muted">{error}</p>
          </Card>
        )}

        {!loading && !error && data && (
          <Card className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-md border-b border-outline-subtle">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">
                  Verification Result
                </p>
                <h1 className="font-headline text-headline-lg text-on-surface mt-0.5">
                  {data.productName}
                </h1>
                <p className="font-body text-body-sm text-on-surface-muted">
                  {data.manufacturerName} · Model{' '}
                  <span className="font-mono text-mono-sm text-on-surface">{data.modelNumber}</span>
                </p>
              </div>
              <Badge tone={getVerificationTone(data.verificationResult)}>
                {data.verificationResult}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md text-body-sm">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">
                  Masked Serial Number
                </p>
                <p className="font-mono text-mono-sm text-secondary mt-0.5">
                  {data.maskedSerialNumber}
                </p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Warranty Status</p>
                <p className="text-on-surface mt-0.5">{data.warrantyStatus}</p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Expiry Date</p>
                <p className="text-on-surface tabular-nums mt-0.5">
                  {formatUtcDate(data.warrantyExpiryDate)}
                </p>
              </div>
            </div>

            {(data.coverageSummary || []).length > 0 && (
              <div className="pt-gutter-md border-t border-outline-subtle flex flex-col gap-gutter-xs">
                <p className="font-title text-title-sm text-on-surface">Coverage Summary</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                  {data.coverageSummary.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between px-gutter-sm py-1.5 rounded bg-surface-sidebar border border-outline text-body-sm"
                    >
                      <span className="text-on-surface">{c.component}</span>
                      <span className="font-mono text-mono-sm text-secondary tabular-nums">
                        {c.durationMonths} months
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}
      </main>

      <footer className="max-w-2xl w-full mx-auto pt-gutter-md border-t border-outline-subtle text-center font-body text-body-sm text-on-surface-muted">
        ClaimBack privacy-safe verification · Customer contact info and invoices are never exposed publicly.
      </footer>
    </div>
  );
}
