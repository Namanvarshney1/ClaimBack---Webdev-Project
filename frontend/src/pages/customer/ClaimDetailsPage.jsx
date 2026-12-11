import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { InvoicePreviewButton } from '../../components/part2/InvoicePreviewButton';
import { ClaimTimeline } from '../../components/part3/ClaimTimeline';
import { EvidenceUploader } from '../../components/part3/EvidenceUploader';
import { claimsApi } from '../../api/claims.api';

const CANCELLABLE_STATUSES = ['Submitted', 'Under Review', 'More Information Required', 'On Hold'];

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ClaimDetailsPage() {
  const { id } = useParams();

  const [claim, setClaim] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBanner, setActionBanner] = useState('');

  // Respond to info request state
  const [responseMsg, setResponseMsg] = useState('');
  const [responseEvidence, setResponseEvidence] = useState([]);
  const [responding, setResponding] = useState(false);
  const [respondError, setRespondError] = useState('');

  // Cancel modal state
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimRes, actRes] = await Promise.all([
        claimsApi.getById(id),
        claimsApi.getActivities(id),
      ]);
      setClaim(claimRes.data?.claim || null);
      setActivities(actRes.data?.activities || []);
    } catch (err) {
      setError(err.message || 'Unable to load claim details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRespond(e) {
    e.preventDefault();
    if (!responseMsg || responseMsg.trim().length < 5) {
      setRespondError('Please enter a response of at least 5 characters.');
      return;
    }
    setResponding(true);
    setRespondError('');
    try {
      await claimsApi.respond(id, {
        message: responseMsg.trim(),
        evidenceIds: responseEvidence.map((f) => f.id),
      });
      setResponseMsg('');
      setResponseEvidence([]);
      setActionBanner('Your response and supporting evidence were submitted for manufacturer review.');
      await loadData();
    } catch (err) {
      setRespondError(err.errors?.[0]?.message || err.message || 'Unable to submit response.');
    } finally {
      setResponding(false);
    }
  }

  async function handleCancelSubmit(e) {
    e.preventDefault();
    if (!cancelReason || cancelReason.trim().length < 3) {
      setCancelError('Please provide a brief cancellation reason.');
      return;
    }
    setCancelling(true);
    setCancelError('');
    try {
      await claimsApi.cancel(id, { reason: cancelReason.trim() });
      setCancelOpen(false);
      setCancelReason('');
      setActionBanner('Claim has been cancelled.');
      await loadData();
    } catch (err) {
      setCancelError(err.errors?.[0]?.message || err.message || 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <AppShell breadcrumb={claim?.claimNumber || 'Claim Details'}>
      {loading && <LoadingState label="Loading claim details..." />}
      {!loading && error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && claim && (
        <div className="space-y-gutter-lg">
          <div className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h1 className="font-headline text-headline-md text-on-surface font-mono">
                  {claim.claimNumber}
                </h1>
                <Badge tone={getToneForStatus(claim.status)}>{claim.status}</Badge>
                <Badge tone={getToneForStatus(claim.eligibilityResult)}>
                  {claim.eligibilityResult}
                </Badge>
              </div>
              <p className="font-body text-body-md text-on-surface-muted mt-1">
                {claim.product?.name} · {claim.manufacturer?.name} · Submitted {formatDate(claim.submittedAt || claim.createdAt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-gutter-sm">
              {CANCELLABLE_STATUSES.includes(claim.status) && (
                <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}>
                  Cancel Claim
                </Button>
              )}
              <Link to="/customer/claims">
                <Button variant="outline" size="sm">Back to My Claims</Button>
              </Link>
            </div>
          </div>

          {actionBanner && <Alert tone="success">{actionBanner}</Alert>}

          {claim.status === 'Rejected' && claim.rejectionReason && (
            <Alert tone="error" title="Rejection Reason">
              {claim.rejectionReason}
            </Alert>
          )}

          {claim.status === 'More Information Required' && (
            <Card
              title="Action Required: Additional Information Requested"
              subtitle="Provide the requested information or documents so the manufacturer can resume review."
            >
              {claim.infoRequests?.length > 0 && (
                <div className="bg-warning-container/40 border border-warning/30 rounded p-gutter-md mb-gutter-md">
                  <p className="font-label text-label-md text-on-warning-container">
                    Latest Reviewer Request:
                  </p>
                  <p className="font-body text-body-md text-on-surface mt-1">
                    {claim.infoRequests[claim.infoRequests.length - 1].message}
                  </p>
                  {claim.infoRequests[claim.infoRequests.length - 1].requiredItems?.length > 0 && (
                    <ul className="list-disc pl-5 mt-2 font-body text-body-sm text-on-surface-muted">
                      {claim.infoRequests[claim.infoRequests.length - 1].requiredItems.map((it, idx) => (
                        <li key={idx}>{it}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <form onSubmit={handleRespond} className="space-y-gutter-md">
                {respondError && <Alert tone="error">{respondError}</Alert>}
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="cust-info-response" className="font-label text-label-md text-on-surface">
                    Your Response
                  </label>
                  <textarea
                    id="cust-info-response"
                    rows={3}
                    value={responseMsg}
                    onChange={(e) => setResponseMsg(e.target.value)}
                    placeholder="Provide the requested clarification or serial details..."
                    className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-md focus:outline-none focus:border-secondary"
                    required
                  />
                </div>
                <EvidenceUploader files={responseEvidence} onChange={setResponseEvidence} />
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={responding}>
                    Submit Response
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <div className="lg:col-span-7 space-y-gutter-lg">
              <Card title="Claim Summary & Eligibility">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Category</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.issueCategory}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Date Noticed</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{formatDate(claim.issueDate)}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Preferred Service</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.preferredServiceMethod}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Eligibility Check</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {claim.eligibilityResult}
                      {claim.eligibilityReason?.length > 0 && ` — ${claim.eligibilityReason.join(' ')}`}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Description</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.description}</dd>
                  </div>
                </dl>
              </Card>

              <Card title="Claim Timeline & Activity History">
                <ClaimTimeline activities={activities} />
              </Card>
            </div>

            <div className="lg:col-span-5 space-y-gutter-lg">
              <Card title="Product & Registration">
                <dl className="space-y-gutter-sm text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Product Model</dt>
                    <dd className="font-title text-title-sm text-on-surface">
                      {claim.product?.name} ({claim.product?.modelNumber})
                    </dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Serial Number</dt>
                    <dd className="font-mono text-on-surface">{claim.registration?.serialNumber || '—'}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Registration Ref</dt>
                    <dd className="font-mono text-on-surface">
                      {claim.registration?.registrationRef || '—'}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-gutter-sm pt-gutter-md mt-gutter-md border-t border-outline-subtle">
                  {claim.registration?.invoice && (
                    <InvoicePreviewButton invoice={claim.registration.invoice} label="View Purchase Invoice" />
                  )}
                  {claim.registration?.id && (
                    <Link to={`/customer/warranties/${claim.registration.id}/pass`}>
                      <Button variant="secondary" size="sm">Warranty Pass</Button>
                    </Link>
                  )}
                </div>
              </Card>

              <Card title="Supporting Evidence">
                {!claim.evidence || claim.evidence.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No evidence attachments uploaded with this claim.
                  </p>
                ) : (
                  <ul className="space-y-gutter-xs">
                    {claim.evidence.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center justify-between gap-gutter-sm bg-surface-elevated border border-outline-subtle rounded px-gutter-md py-gutter-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-body-sm text-on-surface truncate">
                            {doc.originalFileName}
                          </p>
                          <p className="font-mono text-label-sm text-on-surface-muted">
                            {((doc.fileSize || 0) / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <InvoicePreviewButton invoice={doc} label="View" icon="attachment" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {claim.assignedServiceCenter && (
                <Card title="Assigned Service Center">
                  <p className="font-title text-title-sm text-on-surface">
                    {claim.assignedServiceCenter.name}
                  </p>
                  {claim.activeServiceRequest && (
                    <div className="mt-gutter-sm space-y-1 text-body-sm">
                      <p className="text-on-surface-muted">
                        Assignment: <Badge tone={getToneForStatus(claim.activeServiceRequest.assignmentStatus)}>{claim.activeServiceRequest.assignmentStatus}</Badge>
                      </p>
                      <p className="text-on-surface-muted">
                        Repair Stage: <Badge tone={getToneForStatus(claim.activeServiceRequest.repairStatus)}>{claim.activeServiceRequest.repairStatus}</Badge>
                      </p>
                    </div>
                  )}
                </Card>
              )}

              {claim.infoRequests?.length > 0 && (
                <Card title="Information Request History">
                  <div className="space-y-gutter-sm">
                    {claim.infoRequests.map((reqItem) => (
                      <div
                        key={reqItem.id}
                        className="bg-surface-elevated/60 border border-outline-subtle rounded p-gutter-sm space-y-1.5"
                      >
                        <p className="font-label text-label-sm text-on-surface-muted">
                          Requested {formatDate(reqItem.requestedAt)}
                        </p>
                        <p className="font-body text-body-sm text-on-surface">{reqItem.message}</p>
                        {reqItem.response && (
                          <div className="border-t border-outline-subtle pt-1.5 mt-1.5">
                            <p className="font-label text-label-sm text-secondary">
                              Customer Response ({formatDate(reqItem.response.respondedAt)}):
                            </p>
                            <p className="font-body text-body-sm text-on-surface">
                              {reqItem.response.message}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>

          <Modal
            open={cancelOpen}
            onClose={() => setCancelOpen(false)}
            title="Cancel Warranty Claim"
            subtitle={`Confirm cancellation of ${claim.claimNumber}`}
          >
            <form onSubmit={handleCancelSubmit} className="space-y-gutter-md">
              {cancelError && <Alert tone="error">{cancelError}</Alert>}
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="cancel-claim-reason" className="font-label text-label-md text-on-surface">
                  Cancellation Reason
                </label>
                <textarea
                  id="cancel-claim-reason"
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Let us know why you are cancelling this claim..."
                  className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-md focus:outline-none focus:border-secondary"
                  required
                />
              </div>
              <div className="flex justify-end gap-gutter-sm">
                <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
                  Keep Claim
                </Button>
                <Button type="submit" variant="danger" loading={cancelling}>
                  Confirm Cancellation
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      )}
    </AppShell>
  );
}
