import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { EmptyState, LoadingState } from '../../components/ui/States';
import { EvidenceUploader } from '../../components/part3/EvidenceUploader';
import { registrationsApi } from '../../api/registrations.api';
import { warrantiesApi } from '../../api/warranties.api';
import { claimsApi } from '../../api/claims.api';

const ISSUE_CATEGORIES = [
  'Display / Screen',
  'Battery / Power',
  'Audio / Microphone',
  'Hardware Malfunction',
  'Connectivity / Ports',
  'Accessory Defect',
  'Other',
];

const SERVICE_METHODS = [
  'Authorized Service Center',
  'Mail-In Repair',
  'On-Site Inspection',
];

export function SubmitClaimPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRegId = searchParams.get('registeredProductId') || '';

  const [registrations, setRegistrations] = useState([]);
  const [loadingRegs, setLoadingRegs] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [registeredProductId, setRegisteredProductId] = useState(initialRegId);
  const [issueCategory, setIssueCategory] = useState(ISSUE_CATEGORIES[0]);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [preferredServiceMethod, setPreferredServiceMethod] = useState(SERVICE_METHODS[0]);
  const [description, setDescription] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState([]);

  const [eligibilityPreview, setEligibilityPreview] = useState(null);
  const [checkingElig, setCheckingElig] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reviewStep, setReviewStep] = useState(false);

  useEffect(() => {
    let cancelled = false;
    registrationsApi
      .myProducts({ limit: 50 })
      .then((res) => {
        if (cancelled) return;
        const all = res.data?.registrations || [];
        setRegistrations(all);
        const verified = all.filter((r) => r.verificationStatus === 'Verified');
        if (verified.length > 0) {
          const matchesInitial = initialRegId && verified.some((r) => r.id === initialRegId);
          setRegisteredProductId(matchesInitial ? initialRegId : verified[0].id);
        } else {
          setRegisteredProductId('');
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message || 'Unable to load registered products.');
      })
      .finally(() => {
        if (!cancelled) setLoadingRegs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialRegId]);

  const selectedReg = registrations.find((r) => r.id === registeredProductId) || null;
  const verifiedRegs = registrations.filter((r) => r.verificationStatus === 'Verified');

  async function handleCheckEligibility() {
    if (!registeredProductId) return;
    setCheckingElig(true);
    try {
      const res = await warrantiesApi.checkEligibility({
        registeredProductId,
        issueDescription: description || undefined,
      });
      setEligibilityPreview(res.data?.eligibility || null);
    } catch {
      setEligibilityPreview(null);
    } finally {
      setCheckingElig(false);
    }
  }

  useEffect(() => {
    if (registeredProductId) {
      handleCheckEligibility();
    } else {
      setEligibilityPreview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registeredProductId]);

  function validateStepOne() {
    if (!registeredProductId) {
      setSubmitError('Please select a verified registered product.');
      return false;
    }
    if (!description || description.trim().length < 10) {
      setSubmitError('Please describe the issue in at least 10 characters.');
      return false;
    }
    if (!issueDate) {
      setSubmitError('Please enter the date the issue was noticed.');
      return false;
    }
    setSubmitError('');
    return true;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validateStepOne()) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await claimsApi.submit({
        registeredProductId,
        issueCategory,
        description: description.trim(),
        issueDate,
        preferredServiceMethod,
        evidenceIds: evidenceFiles.map((f) => f.id),
      });
      const claim = res.data?.claim;
      if (claim?.id) {
        navigate(`/customer/claims/${claim.id}`, { replace: true });
      } else {
        navigate('/customer/claims', { replace: true });
      }
    } catch (err) {
      setReviewStep(false);
      setSubmitError(err.errors?.[0]?.message || err.message || 'Claim submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell breadcrumb="Submit Warranty Claim">
      <div className="space-y-gutter-lg max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">Submit Warranty Claim</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              File a repair or replacement claim against an active verified warranty registration.
            </p>
          </div>
          <Link to="/customer/claims">
            <Button variant="outline" size="sm">Back to My Claims</Button>
          </Link>
        </div>

        {loadingRegs && <LoadingState label="Loading registered products..." />}
        {loadError && <Alert tone="error">{loadError}</Alert>}

        {!loadingRegs && !loadError && verifiedRegs.length === 0 && (
          <Card>
            <EmptyState
              icon="verified_user"
              title="No verified products ready for claims"
              description="Only products with Verified purchase registrations can be claimed. Register a product or await verification first."
              action={
                <Link to="/customer/products">
                  <Button variant="primary" size="sm">View My Products</Button>
                </Link>
              }
            />
          </Card>
        )}

        {!loadingRegs && verifiedRegs.length > 0 && (
          <form onSubmit={handleSubmit} className="space-y-gutter-lg">
            {submitError && <Alert tone="error">{submitError}</Alert>}

            <Card
              title="1. Select Registered Product & Issue Details"
              subtitle="Warranty coverage and eligibility are verified securely on submission."
            >
              <div className="space-y-gutter-md">
                <Select
                  id="claim-registered-product"
                  label="Registered Product"
                  value={registeredProductId}
                  onChange={(e) => setRegisteredProductId(e.target.value)}
                  disabled={reviewStep}
                  options={verifiedRegs.map((reg) => ({
                    value: reg.id,
                    label: `${reg.product?.name || 'Product'} · SN: ${reg.serialNumber} (${reg.warrantyStatus})`,
                  }))}
                />

                {selectedReg && (
                  <div className="bg-surface-elevated border border-outline rounded p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="space-y-1">
                      <p className="font-title text-title-sm text-on-surface">
                        {selectedReg.product?.name} — {selectedReg.manufacturer?.name}
                      </p>
                      <p className="font-mono text-label-sm text-on-surface-muted">
                        Ref: {selectedReg.registrationRef} · Serial: {selectedReg.serialNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-xs">
                      <Badge tone={getToneForStatus(selectedReg.warrantyStatus)}>
                        {selectedReg.warrantyStatus}
                      </Badge>
                      {eligibilityPreview && (
                        <Badge tone={getToneForStatus(eligibilityPreview.result)}>
                          {eligibilityPreview.result}
                        </Badge>
                      )}
                    </div>
                  </div>
                )}

                {eligibilityPreview?.reasons?.length > 0 && (
                  <Alert
                    tone={
                      eligibilityPreview.result === 'Eligible'
                        ? 'success'
                        : eligibilityPreview.result === 'Not Eligible'
                          ? 'error'
                          : 'warning'
                    }
                    title={`Eligibility Preview: ${eligibilityPreview.result}`}
                  >
                    {eligibilityPreview.reasons.join(' ')}
                  </Alert>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <Select
                    id="claim-issue-category"
                    label="Issue Category"
                    value={issueCategory}
                    onChange={(e) => setIssueCategory(e.target.value)}
                    disabled={reviewStep}
                    options={ISSUE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                  <Input
                    id="claim-issue-date"
                    label="Date Issue Was Noticed"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    disabled={reviewStep}
                    required
                  />
                </div>

                <Select
                  id="claim-service-method"
                  label="Preferred Service Method"
                  value={preferredServiceMethod}
                  onChange={(e) => setPreferredServiceMethod(e.target.value)}
                  disabled={reviewStep}
                  options={SERVICE_METHODS.map((m) => ({ value: m, label: m }))}
                />

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="claim-description" className="font-label text-label-md text-on-surface">
                    Issue Description
                  </label>
                  <textarea
                    id="claim-description"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    onBlur={handleCheckEligibility}
                    disabled={reviewStep}
                    placeholder="Describe symptoms, error codes, or intermittent behavior clearly (min 10 characters)..."
                    className="w-full px-gutter-md py-gutter-sm rounded bg-surface border border-outline text-on-surface placeholder-on-surface-muted/60 font-body text-body-md focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary"
                    required
                  />
                </div>
              </div>
            </Card>

            <Card
              title="2. Supporting Evidence"
              subtitle="Optional photos or diagnostic PDFs help the manufacturer review faster."
            >
              <EvidenceUploader
                files={evidenceFiles}
                onChange={setEvidenceFiles}
                maxFiles={5}
              />
            </Card>

            {reviewStep ? (
              <Card
                title="3. Review & Confirm Claim Submission"
                subtitle="Confirm your claim details before generating an official ClaimBack reference."
              >
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md text-body-sm">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Product</dt>
                    <dd className="font-body text-on-surface mt-0.5">{selectedReg?.product?.name}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Serial Number</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{selectedReg?.serialNumber}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Category & Method</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {issueCategory} · {preferredServiceMethod}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Issue Date</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{issueDate}</dd>
                  </div>
                  <div className="md:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Description</dt>
                    <dd className="font-body text-on-surface mt-0.5">{description}</dd>
                  </div>
                  <div className="md:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-muted">Evidence Attached</dt>
                    <dd className="font-body text-on-surface mt-0.5">
                      {evidenceFiles.length} file(s)
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap justify-end gap-gutter-sm pt-gutter-md mt-gutter-md border-t border-outline">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setReviewStep(false)}
                    disabled={submitting}
                  >
                    Edit Details
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submitting}
                    disabled={eligibilityPreview?.result === 'Not Eligible'}
                  >
                    Confirm & Submit Claim
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="flex flex-wrap justify-end gap-gutter-sm">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCheckEligibility}
                  loading={checkingElig}
                >
                  Re-check Eligibility
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={eligibilityPreview?.result === 'Not Eligible'}
                  onClick={() => {
                    if (validateStepOne()) setReviewStep(true);
                  }}
                >
                  Review Claim
                </Button>
              </div>
            )}
          </form>
        )}
      </div>
    </AppShell>
  );
}
