import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { registrationsApi } from '../../api/registrations.api';
import { warrantiesApi } from '../../api/warranties.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { DeviceThumbnail } from '../../components/ui/DeviceThumbnail';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { InvoicePreviewButton } from '../../components/part2/InvoicePreviewButton';

export function RegisteredProductDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const [reg, setReg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [eligibility, setEligibility] = useState(null);
  const [eligError, setEligError] = useState('');
  const [checkingElig, setCheckingElig] = useState(false);

  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionSerial, setCorrectionSerial] = useState('');
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionError, setCorrectionError] = useState('');
  const [correctionSuccess, setCorrectionSuccess] = useState('');

  async function loadDetails() {
    setLoading(true);
    setError('');
    try {
      const res = await registrationsApi.getById(id);
      setReg(res.data.registration);
    } catch (err) {
      setError(err.message || 'Unable to load registration details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [id]);

  async function runEligibilityCheck() {
    setCheckingElig(true);
    setEligError('');
    try {
      const res = await warrantiesApi.checkEligibility({ registeredProductId: id });
      setEligibility(res.data.eligibility);
    } catch (err) {
      setEligError(err.message || 'Unable to evaluate warranty eligibility.');
    } finally {
      setCheckingElig(false);
    }
  }

  async function handleCorrectionSubmit(e) {
    e.preventDefault();
    setCorrectionError('');
    setCorrectionSuccess('');
    setCorrectionSaving(true);
    try {
      const res = await registrationsApi.requestCorrection(id, {
        reason: correctionReason.trim(),
        requestedFields: correctionSerial.trim() ? { serialNumber: correctionSerial.trim() } : {},
      });
      setReg(res.data.registration);
      setCorrectionOpen(false);
      setCorrectionReason('');
      setCorrectionSerial('');
      setCorrectionSuccess('Correction request submitted for manufacturer review.');
    } catch (err) {
      setCorrectionError(
        err.errors?.[0]?.message || err.message || 'Unable to submit correction request.'
      );
    } finally {
      setCorrectionSaving(false);
    }
  }

  return (
    <AppShell breadcrumb={reg ? reg.registrationRef : 'Registration Details'}>
      <div className="flex items-center justify-between gap-gutter-md flex-wrap">
        <Link
          to="/customer/products"
          className="font-label text-label-md text-secondary hover:text-on-surface"
        >
          ← Back to My Products
        </Link>

        {reg && (
          <div className="flex flex-wrap gap-gutter-sm">
            {reg.verificationStatus === 'Verified' && (
              <Link to={`/customer/claims/new?registeredProductId=${reg.id}`}>
                <Button variant="primary">Submit Claim</Button>
              </Link>
            )}
            <Button variant="secondary" onClick={runEligibilityCheck} loading={checkingElig}>
              Check Warranty Eligibility
            </Button>
            {reg.hasWarrantyPass && (
              <Link to={`/customer/warranties/${reg.id}/pass`}>
                <Button variant="outline">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    qr_code_2
                  </span>
                  <span>Digital Warranty Pass</span>
                </Button>
              </Link>
            )}
          </div>
        )}
      </div>

      {location.state?.justRegistered && (
        <Alert tone="success" title="Product registered">
          Your product registration has been submitted and is currently pending purchase verification.
        </Alert>
      )}

      {correctionSuccess && <Alert tone="success">{correctionSuccess}</Alert>}
      {eligError && <Alert tone="error">{eligError}</Alert>}

      {loading && <LoadingState label="Loading registration record..." />}
      {error && <ErrorState message={error} onRetry={loadDetails} />}

      {!loading && !error && reg && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <Card className="lg:col-span-8 flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row gap-gutter-md items-start">
              <DeviceThumbnail
                type={reg.product?.image || 'laptop'}
                className="w-full sm:w-40 h-32 rounded border border-outline shrink-0"
              />
              <div className="flex-1 flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <span className="font-mono text-mono-sm text-secondary">{reg.registrationRef}</span>
                  <Badge tone={getToneForStatus(reg.verificationStatus)}>
                    {reg.verificationStatus}
                  </Badge>
                  <Badge tone={getToneForStatus(reg.warrantyStatus)}>{reg.warrantyStatus}</Badge>
                </div>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  {reg.product?.name}
                </h1>
                <p className="font-body text-body-md text-on-surface-muted">
                  {reg.manufacturer?.name} · Model{' '}
                  <span className="font-mono text-mono-sm text-on-surface">
                    {reg.product?.modelNumber}
                  </span>
                </p>
                <p className="font-mono text-mono-sm text-on-surface">
                  Serial Number: {reg.serialNumber}
                </p>
              </div>
            </div>

            {reg.rejectionReason && (
              <Alert tone="error" title="Purchase verification rejected">
                {reg.rejectionReason}
              </Alert>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-outline-subtle text-body-sm">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Purchase Date</p>
                <p className="text-on-surface tabular-nums">{formatUtcDate(reg.purchaseDate)}</p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Registered On</p>
                <p className="text-on-surface tabular-nums">{formatUtcDate(reg.createdAt)}</p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Warranty Start</p>
                <p className="text-on-surface tabular-nums">
                  {formatUtcDate(reg.warrantyStartDate)}
                </p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Warranty Expiry</p>
                <p className="text-on-surface tabular-nums">
                  {formatUtcDate(reg.warrantyExpiryDate)}
                </p>
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-subtle flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Retailer</p>
                <p className="font-body text-body-sm text-on-surface">
                  {reg.retailer?.name || 'Direct / Manufacturer Verification'}
                </p>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <InvoicePreviewButton invoice={reg.invoice} label="View Purchase Invoice" />
                {reg.verificationStatus === 'Verified' && (
                  <Button variant="ghost" size="sm" onClick={() => setCorrectionOpen(true)}>
                    Request Correction
                  </Button>
                )}
              </div>
            </div>

            {Array.isArray(reg.correctionRequests) && reg.correctionRequests.length > 0 && (
              <div className="pt-gutter-md border-t border-outline-subtle space-y-gutter-xs">
                <p className="font-label text-label-sm text-on-surface-muted">Correction Requests</p>
                {reg.correctionRequests.map((cr, idx) => (
                  <div
                    key={cr.id || idx}
                    className="flex flex-wrap items-center justify-between gap-gutter-sm bg-surface-elevated/60 border border-outline-subtle rounded px-gutter-sm py-1.5 text-body-sm"
                  >
                    <span className="text-on-surface">{cr.reason}</span>
                    <Badge tone={getToneForStatus(cr.status)}>{cr.status || 'Pending'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Eligibility Result */}
            {eligibility && (
              <Card className="flex flex-col gap-gutter-sm">
                <CardHeader
                  title="Eligibility Check"
                  action={
                    <Badge
                      tone={
                        eligibility.result === 'Eligible'
                          ? 'success'
                          : eligibility.result === 'Requires Manual Review'
                            ? 'warning'
                            : 'error'
                      }
                    >
                      {eligibility.result}
                    </Badge>
                  }
                />
                <ul className="list-disc pl-4 font-body text-body-sm text-on-surface-muted space-y-1">
                  {eligibility.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </Card>
            )}

            {/* Policy Snapshot Card */}
            <Card className="flex flex-col gap-gutter-sm text-body-sm">
              <CardHeader
                title="Preserved Policy Terms"
                subtitle={`Snapshot v${reg.warrantyPolicySnapshot?.policyVersion || 1} (${reg.warrantyPolicySnapshot?.policyCode || ''})`}
              />
              <p className="font-title text-title-sm text-on-surface">
                {reg.warrantyPolicySnapshot?.name}
              </p>
              <div className="flex flex-col gap-1 pt-gutter-xs">
                {(reg.warrantyPolicySnapshot?.coverage || []).map((c, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between px-gutter-sm py-1 rounded bg-surface-sidebar border border-outline"
                  >
                    <span className="text-on-surface">{c.component}</span>
                    <span className="font-mono text-mono-sm text-secondary tabular-nums">
                      {c.durationMonths}m
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-on-surface-muted pt-gutter-xs">
                {reg.warrantyPolicySnapshot?.terms}
              </p>
            </Card>
          </div>
        </div>
      )}

      <Modal
        open={correctionOpen}
        onClose={() => setCorrectionOpen(false)}
        title="Request Registration Correction"
        subtitle="Verified registration records cannot be overwritten directly (FR-REG-07)."
      >
        <form onSubmit={handleCorrectionSubmit} className="flex flex-col gap-gutter-md">
          <Input
            id="cor-serial"
            label="Corrected serial number (optional)"
            value={correctionSerial}
            onChange={(e) => setCorrectionSerial(e.target.value)}
            className="font-mono text-mono-sm"
          />
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="cor-reason" className="font-label text-label-md text-on-surface">
              Reason for correction
            </label>
            <textarea
              id="cor-reason"
              rows={3}
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="Explain what needs to be corrected..."
              className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
              required
            />
          </div>
          {correctionError && <Alert tone="error">{correctionError}</Alert>}
          <div className="flex justify-end gap-gutter-sm">
            <Button variant="secondary" onClick={() => setCorrectionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={correctionSaving}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
