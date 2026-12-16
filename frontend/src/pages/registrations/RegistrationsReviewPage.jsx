import { useEffect, useState } from 'react';
import { registrationsApi } from '../../api/registrations.api';
import { formatUtcDate } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { Alert } from '../../components/ui/Alert';
import { ErrorState } from '../../components/ui/States';
import { InvoicePreviewButton } from '../../components/part2/InvoicePreviewButton';
import { useAuth } from '../../context/AuthContext';
import { ExportCsvButton } from '../../components/part4/ExportCsvButton';

const VERIFICATION_OPTIONS = [
  { value: '', label: 'All verification statuses' },
  { value: 'Pending Verification', label: 'Pending Verification' },
  { value: 'Verified', label: 'Verified' },
  { value: 'Rejected', label: 'Rejected' },
];

export function RegistrationsReviewPage({
  breadcrumb = 'Registrations',
  title = 'Product Registrations & Verification',
  subtitle = 'Review submitted customer purchases, inspect invoices, and activate digital warranty coverage.',
}) {
  const { activeBusiness } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');

  const [selected, setSelected] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  async function loadRegistrations() {
    setLoading(true);
    setError('');
    try {
      const res = await registrationsApi.list({ search, verificationStatus, limit: 50 });
      setRegistrations(res.data?.registrations || []);
    } catch (err) {
      setError(err.message || 'Unable to load product registrations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRegistrations();
  }, [search, verificationStatus, activeBusiness?.id]);

  async function handleDecision(decision) {
    if (!selected) return;
    setActionError('');
    if (decision === 'Rejected' && !rejectReason.trim()) {
      setActionError('A rejection reason is required when rejecting a registration.');
      return;
    }

    setSubmitting(true);
    try {
      await registrationsApi.verify(selected.id, {
        decision,
        rejectionReason: decision === 'Rejected' ? rejectReason.trim() : '',
      });
      setSelected(null);
      setRejectReason('');
      await loadRegistrations();
    } catch (err) {
      setActionError(err.errors?.[0]?.message || err.message || 'Unable to process verification.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell breadcrumb={breadcrumb} searchQuery={search} onSearchChange={setSearch}>
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            {title}
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">{subtitle}</p>
        </div>
        <ExportCsvButton
          resource="verifications"
          params={{ search, verificationStatus }}
        />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <Input
          id="reg-review-search"
          label="Search registrations"
          icon="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Registration ref or serial number..."
        />
        <Select
          id="reg-review-status"
          label="Verification status"
          value={verificationStatus}
          onChange={(e) => setVerificationStatus(e.target.value)}
          options={VERIFICATION_OPTIONS}
        />
      </section>

      {error && <ErrorState message={error} onRetry={loadRegistrations} />}

      <Table
        loading={loading}
        rows={registrations}
        emptyTitle="No registrations found"
        emptyDescription="Submitted customer product registrations matching your filters will appear here."
        columns={[
          {
            key: 'registrationRef',
            label: 'Reference',
            render: (r) => (
              <span className="font-mono text-mono-sm text-secondary whitespace-nowrap">
                {r.registrationRef}
              </span>
            ),
          },
          {
            key: 'product',
            label: 'Product & Serial',
            render: (r) => (
              <div>
                <p className="font-title text-title-sm text-on-surface">
                  {r.product?.name || r.productId}
                </p>
                <p className="font-mono text-mono-sm text-on-surface-muted">{r.serialNumber}</p>
              </div>
            ),
          },
          {
            key: 'purchaseDate',
            label: 'Purchase Date',
            render: (r) => (
              <span className="tabular-nums text-on-surface-muted">
                {formatUtcDate(r.purchaseDate)}
              </span>
            ),
          },
          {
            key: 'verificationStatus',
            label: 'Verification',
            render: (r) => (
              <Badge tone={getToneForStatus(r.verificationStatus)}>{r.verificationStatus}</Badge>
            ),
          },
          {
            key: 'warrantyStatus',
            label: 'Warranty',
            render: (r) => (
              <Badge tone={getToneForStatus(r.warrantyStatus)}>{r.warrantyStatus}</Badge>
            ),
          },
          {
            key: 'actions',
            label: 'Action',
            align: 'right',
            render: (r) => (
              <Button
                variant={r.verificationStatus === 'Pending Verification' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setActionError('');
                  setRejectReason('');
                  setSelected(r);
                }}
              >
                {r.verificationStatus === 'Pending Verification' ? 'Review' : 'Inspect'}
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Purchase Verification · ${selected?.registrationRef || ''}`}
        subtitle={`${selected?.product?.name || ''} (${selected?.serialNumber || ''})`}
        maxWidth="max-w-xl"
      >
        {selected && (
          <div className="flex flex-col gap-gutter-md text-body-sm">
            <div className="grid grid-cols-2 gap-gutter-md p-gutter-md rounded bg-surface-sidebar border border-outline">
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Purchase Date</p>
                <p className="text-on-surface tabular-nums">{formatUtcDate(selected.purchaseDate)}</p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Warranty Window</p>
                <p className="text-on-surface tabular-nums">
                  {formatUtcDate(selected.warrantyStartDate)} →{' '}
                  {formatUtcDate(selected.warrantyExpiryDate)}
                </p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Policy Snapshot</p>
                <p className="text-on-surface">
                  {selected.warrantyPolicySnapshot?.policyCode} (v
                  {selected.warrantyPolicySnapshot?.policyVersion})
                </p>
              </div>
              <div>
                <p className="font-label text-label-sm text-on-surface-muted">Invoice</p>
                <div className="mt-0.5">
                  <InvoicePreviewButton invoice={selected.invoice} label="Inspect Invoice" />
                </div>
              </div>
            </div>

            {selected.verificationStatus === 'Pending Verification' ? (
              <>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reject-reason" className="font-label text-label-md text-on-surface">
                    Rejection reason (required only when rejecting)
                  </label>
                  <textarea
                    id="reject-reason"
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Invoice serial number does not match submitted device"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
                  />
                </div>

                {actionError && <Alert tone="error">{actionError}</Alert>}

                <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
                  <Button
                    variant="danger"
                    loading={submitting}
                    onClick={() => handleDecision('Rejected')}
                  >
                    Reject Purchase
                  </Button>
                  <Button loading={submitting} onClick={() => handleDecision('Verified')}>
                    Verify &amp; Issue Warranty Pass
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between pt-gutter-xs">
                <Badge tone={getToneForStatus(selected.verificationStatus)}>
                  {selected.verificationStatus}
                </Badge>
                <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
