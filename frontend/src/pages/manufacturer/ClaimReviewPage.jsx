import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Select } from '../../components/ui/Select';
import { Input } from '../../components/ui/Input';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { InvoicePreviewButton } from '../../components/part2/InvoicePreviewButton';
import { ClaimTimeline } from '../../components/part3/ClaimTimeline';
import { claimsApi } from '../../api/claims.api';
import { businessesApi } from '../../api/businesses.api';
import { useAuth } from '../../context/AuthContext';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ClaimReviewPage({ backPath = '/manufacturer/claims' }) {
  const { id } = useParams();
  const { user, activeBusiness, memberships } = useAuth();

  const [claim, setClaim] = useState(null);
  const [activities, setActivities] = useState([]);
  const [authorizedServiceCenters, setAuthorizedServiceCenters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Form states
  const [reviewNote, setReviewNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [requiredItemsText, setRequiredItemsText] = useState('');
  const [selectedServiceCenterId, setSelectedServiceCenterId] = useState('');
  const [assignmentNote, setAssignmentNote] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');

  const loadCase = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimRes, actRes] = await Promise.all([
        claimsApi.getById(id),
        claimsApi.getActivities(id),
      ]);
      const loadedClaim = claimRes.data?.claim || null;
      setClaim(loadedClaim);
      setActivities(actRes.data?.activities || []);

      if (user?.role === 'manufacturer' && activeBusiness?.id) {
        const relRes = await businessesApi.listRelationships(activeBusiness.id);
        const rels = relRes.data?.relationships || [];
        const scPartners = rels
          .filter(
            (r) =>
              r.relationshipType === 'Manufacturer-ServiceCenter' &&
              r.status === 'Active' &&
              r.targetBusiness?.status === 'Active'
          )
          .map((r) => r.targetBusiness);
        setAuthorizedServiceCenters(scPartners);
        if (scPartners.length > 0) {
          setSelectedServiceCenterId((prev) => prev || scPartners[0].id);
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to load claim case details.');
    } finally {
      setLoading(false);
    }
  }, [id, user?.role, activeBusiness?.id]);

  useEffect(() => {
    loadCase();
  }, [loadCase]);

  const activeMembership = memberships?.find((m) => m.businessId === activeBusiness?.id);
  const canRetailerReview =
    user?.role === 'retailer' &&
    Boolean(activeMembership?.permissions?.includes('review_claims'));
  const isManufacturerOrAdmin = ['manufacturer', 'super_admin'].includes(user?.role);
  const canVerifyAsRetailer =
    canRetailerReview && claim?.status === 'Submitted';

  async function runAction(fn, successMsg) {
    setBusyAction(true);
    setActionError('');
    setActionSuccess('');
    try {
      await fn();
      setActionSuccess(successMsg);
      await loadCase();
    } catch (err) {
      setActionError(err.errors?.[0]?.message || err.message || 'Action failed.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleStatusChange(nextStatus, note = '') {
    await runAction(
      () => claimsApi.updateStatus(id, { status: nextStatus, note }),
      `Claim moved to ${nextStatus}.`
    );
  }

  async function handleApprove() {
    await runAction(
      () => claimsApi.review(id, { decision: 'Approved', note: reviewNote }),
      'Claim approved and ready for service assignment or resolution.'
    );
    setReviewNote('');
  }

  async function handleReject(e) {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      setActionError('A rejection reason is mandatory when rejecting a claim.');
      return;
    }
    await runAction(
      () =>
        claimsApi.review(id, {
          decision: 'Rejected',
          rejectionReason: rejectionReason.trim(),
          note: reviewNote,
        }),
      'Claim has been rejected with reason recorded.'
    );
    setRejectionReason('');
    setReviewNote('');
  }

  async function handleRequestInfo(e) {
    e.preventDefault();
    if (!infoMessage.trim() || infoMessage.trim().length < 5) {
      setActionError('Please enter at least 5 characters specifying the requested information.');
      return;
    }
    const items = requiredItemsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await runAction(
      () =>
        claimsApi.requestInformation(id, {
          message: infoMessage.trim(),
          requiredItems: items,
        }),
      'Additional information request sent to customer.'
    );
    setInfoMessage('');
    setRequiredItemsText('');
  }

  async function handleAssignServiceCenter(e) {
    e.preventDefault();
    if (!selectedServiceCenterId) {
      setActionError('Please select an authorized service center.');
      return;
    }
    await runAction(
      () =>
        claimsApi.assignServiceCenter(id, {
          serviceCenterId: selectedServiceCenterId,
          note: assignmentNote.trim(),
        }),
      'Service center assigned and notified.'
    );
    setAssignmentNote('');
  }

  const canReviewDecision =
    isManufacturerOrAdmin &&
    ['Submitted', 'Under Review', 'On Hold'].includes(claim?.status);
  const canRequestInfo =
    isManufacturerOrAdmin &&
    ['Submitted', 'Under Review', 'On Hold'].includes(claim?.status);
  const canAssignService =
    user?.role === 'manufacturer' &&
    claim?.status === 'Approved' &&
    !claim?.activeServiceRequest;
  const canConfirmResolved =
    isManufacturerOrAdmin &&
    ['Inspection In Progress', 'Repair In Progress'].includes(claim?.status) &&
    Boolean(
      claim?.activeServiceRequest?.serviceReport &&
        claim?.activeServiceRequest?.awaitingManufacturerConfirmation
    );
  const canClose = isManufacturerOrAdmin && claim?.status === 'Resolved';

  return (
    <AppShell breadcrumb={claim?.claimNumber || 'Claim Review'}>
      {loading && <LoadingState label="Loading claim review workspace..." />}
      {!loading && error && <ErrorState message={error} onRetry={loadCase} />}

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
                {claim.product?.name} · Customer: {claim.customer?.fullName} ({claim.customer?.email}) ·{' '}
                Submitted {formatDate(claim.submittedAt || claim.createdAt)}
              </p>
            </div>
            <Link to={backPath}>
              <Button variant="outline" size="sm">Back to Claims Queue</Button>
            </Link>
          </div>

          {actionSuccess && <Alert tone="success">{actionSuccess}</Alert>}
          {actionError && <Alert tone="error">{actionError}</Alert>}

          {claim.status === 'Rejected' && claim.rejectionReason && (
            <Alert tone="error" title="Rejection Reason">
              {claim.rejectionReason}
            </Alert>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* Left column: Claim Context, Evidence, Service Report, Timeline */}
            <div className="lg:col-span-7 space-y-gutter-lg">
              <Card title="Claim Details & Eligibility Assessment">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Category</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.issueCategory}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Date</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{formatDate(claim.issueDate)}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Product Model</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {claim.product?.name} · SN: {claim.registration?.serialNumber || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Preferred Service</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.preferredServiceMethod}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Eligibility Determination</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      <Badge tone={getToneForStatus(claim.eligibilityResult)}>{claim.eligibilityResult}</Badge>{' '}
                      <span className="ml-2 text-on-surface-muted">
                        {claim.eligibilityReason?.join(' ') || 'Verified against warranty snapshot.'}
                      </span>
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Reported Issue Description</dt>
                    <dd className="font-body text-on-surface mt-0.5">{claim.description}</dd>
                  </div>
                </dl>

                <div className="flex flex-wrap gap-gutter-sm pt-gutter-md mt-gutter-md border-t border-outline-subtle">
                  {claim.registration?.invoice && (
                    <InvoicePreviewButton invoice={claim.registration.invoice} label="Inspect Purchase Invoice" />
                  )}
                </div>
              </Card>

              <Card title="Claim & Inspection Evidence">
                {!claim.evidence || claim.evidence.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No evidence attachments uploaded for this claim yet.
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
                            {doc.mimeType} · {((doc.fileSize || 0) / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <InvoicePreviewButton invoice={doc} label="Preview" icon="attachment" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {claim.activeServiceRequest && (
                <Card
                  title="Active Service Center Operations"
                  subtitle={`Assigned to ${claim.assignedServiceCenter?.name || 'Service Center'}`}
                >
                  <div className="space-y-gutter-sm text-body-sm">
                    <div className="flex flex-wrap gap-gutter-sm items-center">
                      <Badge tone={getToneForStatus(claim.activeServiceRequest.assignmentStatus)}>
                        Assignment: {claim.activeServiceRequest.assignmentStatus}
                      </Badge>
                      <Badge tone={getToneForStatus(claim.activeServiceRequest.repairStatus)}>
                        Repair: {claim.activeServiceRequest.repairStatus}
                      </Badge>
                    </div>
                    {claim.activeServiceRequest.inspectionDetails && (
                      <div className="bg-surface-elevated/60 border border-outline-subtle rounded p-gutter-sm">
                        <p className="font-label text-label-sm text-secondary">Inspection Diagnosis</p>
                        <p className="text-on-surface mt-0.5">
                          {claim.activeServiceRequest.diagnosis ||
                            claim.activeServiceRequest.inspectionDetails.diagnosis ||
                            'Recorded'}
                        </p>
                        <p className="text-on-surface-muted text-label-sm mt-1">
                          Findings: {claim.activeServiceRequest.inspectionDetails.findings}
                        </p>
                      </div>
                    )}
                    {claim.activeServiceRequest.serviceReport && (
                      <div className="bg-success-container/30 border border-success/30 rounded p-gutter-sm">
                        <p className="font-label text-label-sm text-on-success-container">
                          Final Service Report ({claim.activeServiceRequest.resolutionType})
                        </p>
                        <p className="text-on-surface mt-0.5">
                          {claim.activeServiceRequest.serviceReport.summary}
                        </p>
                        {claim.activeServiceRequest.awaitingManufacturerConfirmation && (
                          <p className="font-label text-label-sm text-warning mt-1">
                            Awaiting manufacturer confirmation to mark claim Resolved.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              )}

              <Card title="Claim Activities & Audit Timeline">
                <ClaimTimeline activities={activities} />
              </Card>
            </div>

            {/* Right column: Role-Authorized Actions */}
            <div className="lg:col-span-5 space-y-gutter-lg">
              {canVerifyAsRetailer && (
                <Card
                  title="Retailer Purchase Verification"
                  subtitle="Record purchase verification status or request customer clarification."
                >
                  <div className="flex flex-wrap gap-gutter-sm">
                    <Button
                      variant="secondary"
                      loading={busyAction}
                      onClick={() => handleStatusChange('Under Review', 'Retailer verified point-of-sale purchase record.')}
                    >
                      Verify Purchase & Forward
                    </Button>
                  </div>
                </Card>
              )}

              {isManufacturerOrAdmin && (
                <>
                  <Card title="Workflow Actions">
                    <div className="flex flex-wrap gap-gutter-xs">
                      {claim.status === 'Submitted' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busyAction}
                          onClick={() => handleStatusChange('Under Review', 'Claim opened for manufacturer review.')}
                        >
                          Start Review
                        </Button>
                      )}
                      {['Submitted', 'Under Review', 'Approved', 'Service Assigned', 'Inspection In Progress', 'Repair In Progress'].includes(claim.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={busyAction}
                          onClick={() => handleStatusChange('On Hold', 'Placed on hold for internal audit.')}
                        >
                          Place On Hold
                        </Button>
                      )}
                      {claim.status === 'On Hold' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busyAction}
                          onClick={() => handleStatusChange('Under Review', 'Resumed review from On Hold.')}
                        >
                          Resume Review
                        </Button>
                      )}
                    </div>
                  </Card>

                  {canReviewDecision && (
                    <Card title="Review Decision (Approve or Reject)">
                      <div className="space-y-gutter-md">
                        <Input
                          id="review-note"
                          label="Reviewer Note (optional)"
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Internal verification note or coverage remarks"
                        />
                        <Button
                          type="button"
                          variant="primary"
                          className="w-full"
                          loading={busyAction}
                          onClick={handleApprove}
                        >
                          Approve Claim
                        </Button>

                        <form onSubmit={handleReject} className="pt-gutter-md border-t border-outline-subtle space-y-gutter-sm">
                          <label htmlFor="rejection-reason" className="font-label text-label-md text-on-surface block">
                            Rejection Reason (Mandatory for rejection)
                          </label>
                          <textarea
                            id="rejection-reason"
                            rows={2}
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Explain clearly why the claim is rejected..."
                            className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary"
                          />
                          <Button type="submit" variant="danger" className="w-full" loading={busyAction}>
                            Reject Claim
                          </Button>
                        </form>
                      </div>
                    </Card>
                  )}

                  {canRequestInfo && (
                    <Card title="Request Additional Information">
                      <form onSubmit={handleRequestInfo} className="space-y-gutter-sm">
                        <label htmlFor="info-request-msg" className="font-label text-label-md text-on-surface block">
                          Message to Customer
                        </label>
                        <textarea
                          id="info-request-msg"
                          rows={3}
                          value={infoMessage}
                          onChange={(e) => setInfoMessage(e.target.value)}
                          placeholder="Specify missing photos, serial plate, or diagnostic logs..."
                          className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary"
                        />
                        <Input
                          id="info-required-items"
                          label="Required Items (comma separated, optional)"
                          value={requiredItemsText}
                          onChange={(e) => setRequiredItemsText(e.target.value)}
                          placeholder="Serial label photo, Battery health screenshot"
                        />
                        <Button type="submit" variant="secondary" className="w-full" loading={busyAction}>
                          Send Information Request
                        </Button>
                      </form>
                    </Card>
                  )}

                  {canAssignService && (
                    <Card
                      title="Assign Authorized Service Center"
                      subtitle="Only active partner service centers authorized by your business can be assigned."
                    >
                      {authorizedServiceCenters.length === 0 ? (
                        <Alert tone="warning">
                          No active authorized service centers found. Configure service center relationships in Workspace & Team.
                        </Alert>
                      ) : (
                        <form onSubmit={handleAssignServiceCenter} className="space-y-gutter-sm">
                          <Select
                            id="assign-service-center"
                            label="Authorized Service Center"
                            value={selectedServiceCenterId}
                            onChange={(e) => setSelectedServiceCenterId(e.target.value)}
                            options={authorizedServiceCenters.map((sc) => ({
                              value: sc.id,
                              label: `${sc.name} (${sc.address?.city || sc.country})`,
                            }))}
                          />
                          <Input
                            id="assign-note"
                            label="Dispatch Note (optional)"
                            value={assignmentNote}
                            onChange={(e) => setAssignmentNote(e.target.value)}
                            placeholder="Priority diagnostic instructions..."
                          />
                          <Button type="submit" variant="primary" className="w-full" loading={busyAction}>
                            Assign Service Center
                          </Button>
                        </form>
                      )}
                    </Card>
                  )}

                  {(canConfirmResolved || canClose) && (
                    <Card title="Resolution & Closure">
                      <div className="space-y-gutter-sm">
                        <Input
                          id="resolution-note"
                          label="Confirmation / Closure Note"
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="Repair verified or replacement unit dispatched..."
                        />
                        {canConfirmResolved && (
                          <Button
                            variant="primary"
                            className="w-full"
                            loading={busyAction}
                            onClick={() =>
                              handleStatusChange('Resolved', resolutionNote || 'Manufacturer confirmed service completion.')
                            }
                          >
                            Confirm Resolution (Mark Resolved)
                          </Button>
                        )}
                        {canClose && (
                          <Button
                            variant="secondary"
                            className="w-full"
                            loading={busyAction}
                            onClick={() =>
                              handleStatusChange('Closed', resolutionNote || 'Claim closed after resolution.')
                            }
                          >
                            Close Claim
                          </Button>
                        )}
                      </div>
                    </Card>
                  )}
                </>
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
                          Requested {formatDate(reqItem.requestedAt)} by {reqItem.requestedByName || 'Reviewer'}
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
        </div>
      )}
    </AppShell>
  );
}
