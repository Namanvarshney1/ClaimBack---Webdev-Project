import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { InvoicePreviewButton } from '../../components/part2/InvoicePreviewButton';
import { ClaimTimeline } from '../../components/part3/ClaimTimeline';
import { EvidenceUploader } from '../../components/part3/EvidenceUploader';
import { serviceRequestsApi } from '../../api/serviceRequests.api';
import { claimsApi } from '../../api/claims.api';

const ALLOWED_REPAIR_NEXT = {
  Accepted: [
    'Inspection In Progress',
    'Awaiting Parts',
    'Repair In Progress',
    'Replacement Recommended',
    'Unable to Repair',
  ],
  'Inspection Pending': [
    'Inspection In Progress',
    'Awaiting Parts',
    'Repair In Progress',
    'Replacement Recommended',
    'Unable to Repair',
  ],
  'Inspection In Progress': [
    'Awaiting Parts',
    'Repair In Progress',
    'Repair Completed',
    'Replacement Recommended',
    'Unable to Repair',
  ],
  'Awaiting Parts': ['Repair In Progress', 'Replacement Recommended', 'Unable to Repair'],
  'Repair In Progress': ['Awaiting Parts', 'Repair Completed', 'Replacement Recommended', 'Unable to Repair'],
  'Repair Completed': [],
  'Replacement Recommended': [],
  'Unable to Repair': [],
};

const REPAIR_UPDATE_OPTIONS = [
  'Inspection In Progress',
  'Awaiting Parts',
  'Repair In Progress',
  'Repair Completed',
  'Replacement Recommended',
  'Unable to Repair',
];

const RESOLUTION_TYPES = [
  'Repaired',
  'Replacement Recommended',
  'Unable to Repair',
];

export function ServiceRequestDetailsPage() {
  const { id } = useParams();

  const [sr, setSr] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  // Accept / Decline
  const [declineReason, setDeclineReason] = useState('');

  // Inspection
  const [inspectionDate, setInspectionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [diagnosis, setDiagnosis] = useState('');
  const [productCondition, setProductCondition] = useState('');
  const [findings, setFindings] = useState('');
  const [inspectionEvidence, setInspectionEvidence] = useState([]);

  // Repair updates
  const [repairStatus, setRepairStatus] = useState('Repair In Progress');
  const [repairDetails, setRepairDetails] = useState('');
  const [partsText, setPartsText] = useState('');
  const [repairNote, setRepairNote] = useState('');

  // Final report
  const [resolutionType, setResolutionType] = useState('Repaired');
  const [reportSummary, setReportSummary] = useState('');
  const [reportPartsText, setReportPartsText] = useState('');
  const [reportEvidence, setReportEvidence] = useState([]);

  const loadJob = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await serviceRequestsApi.getById(id);
      const data = res.data?.serviceRequest || null;
      setSr(data);
      if (
        data?.claimId &&
        data.assignmentStatus !== 'Declined' &&
        data.assignmentStatus !== 'Cancelled'
      ) {
        try {
          const actRes = await claimsApi.getActivities(data.claimId);
          setActivities(actRes.data?.activities || []);
        } catch {
          setActivities([]);
        }
      } else {
        setActivities([]);
      }
      if (data?.inspectionDetails || data?.diagnosis) {
        setDiagnosis(data.diagnosis || data.inspectionDetails?.diagnosis || '');
        setProductCondition(data.inspectionDetails?.productCondition || '');
        setFindings(data.inspectionDetails?.findings || '');
      }
      const allowedNext = ALLOWED_REPAIR_NEXT[data?.repairStatus] || REPAIR_UPDATE_OPTIONS;
      if (allowedNext.length > 0) {
        setRepairStatus((prev) => (allowedNext.includes(prev) ? prev : allowedNext[0]));
      }
    } catch (err) {
      setError(err.message || 'Unable to load service request.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  async function runAction(fn, msg) {
    setBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      await fn();
      setActionSuccess(msg);
      await loadJob();
    } catch (err) {
      setActionError(err.errors?.[0]?.message || err.message || 'Operation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept() {
    await runAction(
      () => serviceRequestsApi.accept(id),
      'Service assignment accepted. You can now record inspection findings.'
    );
  }

  async function handleDecline(e) {
    e.preventDefault();
    if (!declineReason.trim() || declineReason.trim().length < 5) {
      setActionError('Please enter a decline reason (at least 5 characters).');
      return;
    }
    await runAction(
      () => serviceRequestsApi.decline(id, { reason: declineReason.trim() }),
      'Assignment declined. Claim returned to manufacturer queue.'
    );
    setDeclineReason('');
  }

  async function handleInspection(e) {
    e.preventDefault();
    if (!diagnosis.trim() || !productCondition.trim() || !findings.trim()) {
      setActionError('Please enter diagnosis, product condition, and technical findings.');
      return;
    }
    await runAction(
      () =>
        serviceRequestsApi.submitInspection(id, {
          inspectionDate,
          diagnosis: diagnosis.trim(),
          productCondition: productCondition.trim(),
          findings: findings.trim(),
          supportingEvidenceIds: inspectionEvidence.map((f) => f.id),
        }),
      'Inspection recorded and manufacturer notified.'
    );
  }

  async function handleRepairUpdate(e) {
    e.preventDefault();
    const partsUsed = partsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await runAction(
      () =>
        serviceRequestsApi.updateRepairStatus(id, {
          repairStatus,
          repairDetails: repairDetails.trim(),
          partsUsed,
          note: repairNote.trim(),
        }),
      `Repair status updated to ${repairStatus}.`
    );
    setRepairNote('');
  }

  async function handleFinalReport(e) {
    e.preventDefault();
    if (reportSummary.trim().length < 5) {
      setActionError('Please provide a meaningful final report summary (at least 5 characters).');
      return;
    }
    const partsUsed = reportPartsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await runAction(
      () =>
        serviceRequestsApi.submitFinalReport(id, {
          resolutionType,
          summary: reportSummary.trim(),
          partsUsed,
          supportingEvidenceIds: reportEvidence.map((f) => f.id),
        }),
      'Final service report submitted for manufacturer confirmation.'
    );
  }

  return (
    <AppShell breadcrumb={sr?.claim?.claimNumber || 'Service Request'}>
      {loading && <LoadingState label="Loading service job..." />}
      {!loading && error && <ErrorState message={error} onRetry={loadJob} />}

      {!loading && !error && sr && (
        <div className="space-y-gutter-lg">
          <div className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h1 className="font-headline text-headline-md text-on-surface font-mono">
                  {sr.claim?.claimNumber || sr.claimId}
                </h1>
                <Badge tone={getToneForStatus(sr.assignmentStatus)}>{sr.assignmentStatus}</Badge>
                <Badge tone={getToneForStatus(sr.repairStatus)}>{sr.repairStatus}</Badge>
              </div>
              <p className="font-body text-body-md text-on-surface-muted mt-1">
                {sr.product?.name} · SN: {sr.serialNumber || '—'} · Manufacturer: {sr.manufacturer?.name}
              </p>
            </div>
            <Link to="/service-center/requests">
              <Button variant="outline" size="sm">Back to Assigned Requests</Button>
            </Link>
          </div>

          {actionSuccess && <Alert tone="success">{actionSuccess}</Alert>}
          {actionError && <Alert tone="error">{actionError}</Alert>}

          {sr.assignmentStatus === 'Declined' && (
            <Alert tone="warning" title="Assignment Declined">
              Decline Reason: {sr.declineReason}
            </Alert>
          )}

          {sr.serviceReport && (
            <Alert
              tone={sr.claim?.status === 'Resolved' || sr.claim?.status === 'Closed' ? 'success' : 'info'}
              title={`Final Report Submitted (${sr.resolutionType})`}
            >
              {sr.serviceReport.summary}
              {sr.awaitingManufacturerConfirmation &&
                sr.claim?.status !== 'Resolved' &&
                sr.claim?.status !== 'Closed' && (
                  <span className="block mt-1 font-label text-label-sm">
                    Awaiting manufacturer confirmation to mark the claim Resolved.
                  </span>
                )}
            </Alert>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* Left column: Claim Context, Evidence, Timeline */}
            <div className="lg:col-span-6 space-y-gutter-lg">
              <Card title="Dispatched Claim Information">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Product Model</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {sr.product?.name} ({sr.product?.modelNumber})
                    </dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Serial Number</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{sr.serialNumber || '—'}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Category</dt>
                    <dd className="font-body text-on-surface mt-0.5">{sr.claim?.issueCategory}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Service Method</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {sr.claim?.preferredServiceMethod}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Reported Symptoms</dt>
                    <dd className="font-body text-on-surface mt-0.5">{sr.claim?.description}</dd>
                  </div>
                  {sr.assignmentNote && (
                    <div className="sm:col-span-2">
                      <dt className="font-label text-label-sm text-on-surface-muted">Manufacturer Note</dt>
                      <dd className="font-body text-on-surface mt-0.5">{sr.assignmentNote}</dd>
                    </div>
                  )}
                </dl>
              </Card>

              <Card title="Case Evidence Attachments">
                {!sr.evidence || sr.evidence.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No customer or diagnostic evidence files uploaded yet.
                  </p>
                ) : (
                  <ul className="space-y-gutter-xs">
                    {sr.evidence.map((doc) => (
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

              <Card title="Claim & Service Timeline">
                <ClaimTimeline activities={activities} />
              </Card>
            </div>

            {/* Right column: Service Center Operations Forms */}
            <div className="lg:col-span-6 space-y-gutter-lg">
              {sr.assignmentStatus === 'Assigned' && (
                <Card
                  title="Accept or Decline Assignment"
                  subtitle="Review case capacity before accepting dispatch."
                >
                  <div className="space-y-gutter-md">
                    <Button
                      variant="primary"
                      className="w-full"
                      loading={busy}
                      onClick={handleAccept}
                    >
                      Accept Service Assignment
                    </Button>

                    <form onSubmit={handleDecline} className="pt-gutter-md border-t border-outline-subtle space-y-gutter-sm">
                      <label htmlFor="sc-decline-reason" className="font-label text-label-md text-on-surface block">
                        Decline Reason (Mandatory if declining)
                      </label>
                      <textarea
                        id="sc-decline-reason"
                        rows={2}
                        value={declineReason}
                        onChange={(e) => setDeclineReason(e.target.value)}
                        placeholder="Explain capacity, tooling, or parts constraint..."
                        className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary"
                      />
                      <Button type="submit" variant="danger" className="w-full" loading={busy}>
                        Decline Assignment
                      </Button>
                    </form>
                  </div>
                </Card>
              )}

              {sr.assignmentStatus === 'Accepted' && !sr.serviceReport && (
                <>
                  <Card title="1. Record Diagnostic Inspection">
                    <form onSubmit={handleInspection} className="space-y-gutter-sm">
                      <Input
                        id="sc-inspection-date"
                        label="Inspection Date"
                        type="date"
                        value={inspectionDate}
                        onChange={(e) => setInspectionDate(e.target.value)}
                        required
                      />
                      <Input
                        id="sc-diagnosis"
                        label="Diagnosis"
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="Root technical diagnosis..."
                        required
                      />
                      <Input
                        id="sc-condition"
                        label="Product Physical Condition"
                        value={productCondition}
                        onChange={(e) => setProductCondition(e.target.value)}
                        placeholder="e.g. Clean chassis, no liquid ingress"
                        required
                      />
                      <div className="flex flex-col gap-gutter-xs">
                        <label htmlFor="sc-findings" className="font-label text-label-md text-on-surface">
                          Technical Findings
                        </label>
                        <textarea
                          id="sc-findings"
                          rows={3}
                          value={findings}
                          onChange={(e) => setFindings(e.target.value)}
                          placeholder="Bench test measurements and component findings..."
                          className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary"
                          required
                        />
                      </div>
                      <EvidenceUploader
                        files={inspectionEvidence}
                        onChange={setInspectionEvidence}
                        label="Inspection Evidence (optional)"
                      />
                      <Button type="submit" variant="secondary" className="w-full" loading={busy}>
                        Save Inspection Findings
                      </Button>
                    </form>
                  </Card>

                  {(ALLOWED_REPAIR_NEXT[sr.repairStatus] || REPAIR_UPDATE_OPTIONS).length > 0 && (
                    <Card title="2. Update Repair Progress">
                      <form onSubmit={handleRepairUpdate} className="space-y-gutter-sm">
                        <Select
                          id="sc-repair-status"
                          label="Repair Status"
                          value={repairStatus}
                          onChange={(e) => setRepairStatus(e.target.value)}
                          options={(ALLOWED_REPAIR_NEXT[sr.repairStatus] || REPAIR_UPDATE_OPTIONS).map(
                            (opt) => ({ value: opt, label: opt })
                          )}
                        />
                      <Input
                        id="sc-repair-details"
                        label="Repair Work Details"
                        value={repairDetails}
                        onChange={(e) => setRepairDetails(e.target.value)}
                        placeholder="Describe repair steps or replacement assessment..."
                      />
                      <Input
                        id="sc-parts-used"
                        label="Parts Used (comma separated, optional)"
                        value={partsText}
                        onChange={(e) => setPartsText(e.target.value)}
                        placeholder="e.g. USB-PD IC, Thermal Pad"
                      />
                      <Input
                        id="sc-repair-note"
                        label="Timeline Update Note (optional)"
                        value={repairNote}
                        onChange={(e) => setRepairNote(e.target.value)}
                        placeholder="Update visible in claim activity timeline..."
                      />
                      <Button type="submit" variant="outline" className="w-full" loading={busy}>
                        Post Repair Status Update
                      </Button>
                    </form>
                  </Card>
                  )}

                  <Card
                    title="3. Submit Final Service Report"
                    subtitle="Manufacturer confirms completion before claim moves to Resolved."
                  >
                    <form onSubmit={handleFinalReport} className="space-y-gutter-sm">
                      <Select
                        id="sc-resolution-type"
                        label="Resolution Outcome"
                        value={resolutionType}
                        onChange={(e) => setResolutionType(e.target.value)}
                        options={RESOLUTION_TYPES.map((t) => ({ value: t, label: t }))}
                      />
                      <div className="flex flex-col gap-gutter-xs">
                        <label htmlFor="sc-report-summary" className="font-label text-label-md text-on-surface">
                          Final Service Report Summary
                        </label>
                        <textarea
                          id="sc-report-summary"
                          rows={3}
                          value={reportSummary}
                          onChange={(e) => setReportSummary(e.target.value)}
                          placeholder="Complete summary of repair verification, QC tests, or replacement justification..."
                          className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-secondary"
                          required
                        />
                      </div>
                      <Input
                        id="sc-report-parts"
                        label="Final Parts Summary (comma separated, optional)"
                        value={reportPartsText}
                        onChange={(e) => setReportPartsText(e.target.value)}
                        placeholder="e.g. Logic board rev-B"
                      />
                      <EvidenceUploader
                        files={reportEvidence}
                        onChange={setReportEvidence}
                        label="Final Report Evidence / QA Sheet (optional)"
                      />
                      <Button type="submit" variant="primary" className="w-full" loading={busy}>
                        Submit Final Service Report
                      </Button>
                    </form>
                  </Card>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
