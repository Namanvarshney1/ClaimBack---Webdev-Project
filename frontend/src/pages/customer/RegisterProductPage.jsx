import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { productsApi } from '../../api/products.api';
import { warrantiesApi } from '../../api/warranties.api';
import { filesApi } from '../../api/files.api';
import { registrationsApi } from '../../api/registrations.api';
import { toIsoDateInput } from '../../utils/formatDate';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function RegisterProductPage() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [policies, setPolicies] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState('');

  const [serialNumber, setSerialNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(toIsoDateInput(new Date()));
  const [retailerId, setRetailerId] = useState('');
  const [warrantyPolicyId, setWarrantyPolicyId] = useState('');

  const [uploadedInvoice, setUploadedInvoice] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const selectedProduct = products.find((p) => p.id === selectedProductId) || null;
  const selectedPolicy = policies.find((p) => p.id === warrantyPolicyId) || null;

  const loadCatalog = useCallback(async () => {
    setLoadingProducts(true);
    setLoadError('');
    try {
      const aggregated = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await productsApi.list({ page, limit: 100 });
        const batch = res.data?.products || [];
        aggregated.push(...batch);
        totalPages = res.data?.pagination?.totalPages || 1;
        page += 1;
      } while (page <= totalPages);

      setProducts(aggregated);
      setSelectedProductId((prev) => {
        if (prev && aggregated.some((p) => p.id === prev)) return prev;
        return aggregated[0]?.id || '';
      });
    } catch (err) {
      setLoadError(err.message || 'Unable to load eligible products.');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!selectedProductId) {
      setPolicies([]);
      setRetailers([]);
      setWarrantyPolicyId('');
      setRetailerId('');
      setOptionsError('');
      return;
    }

    let active = true;
    async function loadProductOptions() {
      setLoadingOptions(true);
      setOptionsError('');
      setPolicies([]);
      setRetailers([]);
      setWarrantyPolicyId('');
      setRetailerId('');
      try {
        const [polRes, retRes] = await Promise.all([
          warrantiesApi.listPolicies({ productId: selectedProductId }),
          productsApi.getAuthorizedRetailers(selectedProductId),
        ]);
        if (!active) return;
        const polList = polRes.data?.policies || [];
        setPolicies(polList);
        setWarrantyPolicyId(polList[0]?.id || '');
        setRetailers(retRes.data?.retailers || []);
      } catch (err) {
        if (active) {
          setPolicies([]);
          setRetailers([]);
          setWarrantyPolicyId('');
          setOptionsError(
            err.errors?.[0]?.message ||
              err.message ||
              'Unable to load applicable warranty policies for the selected product.'
          );
        }
      } finally {
        if (active) {
          setLoadingOptions(false);
        }
      }
    }
    loadProductOptions();
    return () => {
      active = false;
    };
  }, [selectedProductId]);

  async function handleInvoiceFileChange(e) {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      setFileError('Unsupported file format. Please upload a PDF, JPG, JPEG, or PNG invoice.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setFileError('Invoice file exceeds the 5 MB limit.');
      return;
    }

    setUploadingFile(true);
    try {
      const res = await filesApi.uploadInvoice(file);
      setUploadedInvoice(res.data.invoice);
    } catch (err) {
      setFileError(err.errors?.[0]?.message || err.message || 'Failed to upload invoice.');
      setUploadedInvoice(null);
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    if (!selectedProductId) {
      setSubmitError('Please select a product.');
      return;
    }
    if (!serialNumber.trim()) {
      setSubmitError('Serial number is required.');
      return;
    }
    if (!purchaseDate) {
      setSubmitError('Purchase date is required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registrationsApi.register({
        productId: selectedProductId,
        serialNumber: serialNumber.trim(),
        purchaseDate,
        retailerId: retailerId || null,
        warrantyPolicyId: warrantyPolicyId || null,
        invoiceId: uploadedInvoice?.id || null,
      });
      navigate(`/customer/products/${res.data.registration.id}`, {
        state: { justRegistered: true },
      });
    } catch (err) {
      setSubmitError(err.errors?.[0]?.message || err.message || 'Unable to register product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell breadcrumb="Register Product">
      <section>
        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
          Register a Purchased Product
        </h1>
        <p className="font-body text-body-md text-on-surface-muted mt-1">
          Submit your serial number and purchase invoice to verify eligibility and activate your Digital Warranty Pass.
        </p>
      </section>

      {loadingProducts && <LoadingState label="Loading eligible product catalog..." />}
      {loadError && <ErrorState message={loadError} onRetry={loadCatalog} />}

      {!loadingProducts && !loadError && products.length === 0 && (
        <Card>
          <EmptyState
            icon="inventory_2"
            title="No eligible products available"
            description="No active, customer-visible manufacturer products are currently available for registration. Please check back once a manufacturer publishes eligible catalog models."
            action={
              <div className="flex flex-wrap gap-gutter-sm justify-center">
                <Button variant="secondary" onClick={loadCatalog}>
                  Refresh Catalog
                </Button>
                <Link to="/customer/products">
                  <Button variant="outline">Back to My Products</Button>
                </Link>
              </div>
            }
          />
        </Card>
      )}

      {!loadingProducts && !loadError && products.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <Card className="lg:col-span-8">
            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <Select
                id="reg-product"
                label="Product"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                options={products.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.modelNumber}) — ${p.manufacturer?.name || p.brand}`,
                }))}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <Input
                  id="reg-serial"
                  label="Serial number"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder={
                    selectedProduct?.serialNumberRules?.exampleFormat || 'Enter device serial number'
                  }
                  helperText={
                    selectedProduct?.serialNumberRules?.exampleFormat
                      ? `Format example: ${selectedProduct.serialNumberRules.exampleFormat}`
                      : undefined
                  }
                  className="font-mono text-mono-sm"
                  required
                />
                <Input
                  id="reg-purchase-date"
                  label="Purchase date"
                  type="date"
                  max={toIsoDateInput(new Date())}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <Select
                  id="reg-retailer"
                  label="Authorized retailer (optional)"
                  value={retailerId}
                  onChange={(e) => setRetailerId(e.target.value)}
                  options={[
                    { value: '', label: 'Direct / Other seller (Manufacturer verification)' },
                    ...retailers.map((r) => ({ value: r.id, label: r.name })),
                  ]}
                />

                <Select
                  id="reg-policy"
                  label="Applicable warranty policy"
                  value={warrantyPolicyId}
                  onChange={(e) => setWarrantyPolicyId(e.target.value)}
                  disabled={loadingOptions || policies.length === 0}
                  options={
                    loadingOptions
                      ? [{ value: '', label: 'Loading applicable policies...' }]
                      : policies.length > 0
                        ? policies.map((pol) => ({
                            value: pol.id,
                            label: `${pol.name} (${pol.durationMonths} months)`,
                          }))
                        : [{ value: '', label: 'No active policy available' }]
                  }
                />
              </div>

              {optionsError && <Alert tone="error">{optionsError}</Alert>}
              {!loadingOptions && !optionsError && selectedProduct && policies.length === 0 && (
                <Alert tone="warning" title="No applicable warranty policy">
                  This product currently has no active effective warranty policy configured by its
                  manufacturer, so registration cannot be completed yet.
                </Alert>
              )}

              {/* Invoice Upload Section */}
              <div className="p-gutter-md rounded bg-surface-sidebar border border-outline flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                  <div>
                    <label
                      htmlFor="reg-invoice-file"
                      className="font-title text-title-sm text-on-surface block"
                    >
                      Purchase Invoice (PDF, JPG, JPEG, PNG · max 5 MB)
                    </label>
                    <p className="font-body text-body-sm text-on-surface-muted">
                      Stored securely and accessible only to you and verifying businesses.
                    </p>
                  </div>
                  {uploadedInvoice && <Badge tone="success">Uploaded</Badge>}
                </div>

                <input
                  ref={fileInputRef}
                  id="reg-invoice-file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleInvoiceFileChange}
                  disabled={uploadingFile}
                  className="block w-full text-body-sm text-on-surface-muted file:mr-4 file:py-1.5 file:px-gutter-md file:rounded file:border file:border-outline file:bg-surface-elevated file:text-on-surface file:font-label file:text-label-md hover:file:border-secondary cursor-pointer"
                />

                {uploadingFile && (
                  <p className="font-body text-body-sm text-secondary">Uploading invoice...</p>
                )}

                {uploadedInvoice && (
                  <div className="flex items-center justify-between px-gutter-sm py-1.5 rounded bg-surface-card border border-outline text-body-sm">
                    <span className="font-mono text-mono-sm text-on-surface truncate">
                      {uploadedInvoice.originalFileName} ({((uploadedInvoice.fileSize || 0) / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const oldId = uploadedInvoice?.id;
                        setUploadedInvoice(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                        if (oldId) filesApi.deleteFile(oldId).catch(() => {});
                      }}
                      className="text-on-surface-muted hover:text-error font-label text-label-sm cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                {fileError && <Alert tone="error">{fileError}</Alert>}
              </div>

              {submitError && <Alert tone="error">{submitError}</Alert>}

              <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
                <Button variant="secondary" onClick={() => navigate('/customer/products')}>
                  Cancel
                </Button>
                <Button type="submit" loading={submitting} disabled={loadingOptions || !selectedPolicy}>
                  Submit Product Registration
                </Button>
              </div>
            </form>
          </Card>

          {/* Policy Coverage Summary Card */}
          <Card className="lg:col-span-4 flex flex-col gap-gutter-md">
            <CardHeader
              title="Coverage Preview"
              subtitle="Calculated and enforced on the backend upon submission."
            />
            {selectedPolicy ? (
              <div className="flex flex-col gap-gutter-sm text-body-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-secondary">
                    {selectedPolicy.policyCode}
                  </span>
                  <Badge tone="success">v{selectedPolicy.policyVersion}</Badge>
                </div>
                <p className="font-title text-title-sm text-on-surface">{selectedPolicy.name}</p>
                <p className="text-on-surface-muted tabular-nums">
                  Standard term: <span className="text-on-surface">{selectedPolicy.durationMonths} months</span>
                </p>

                {(selectedPolicy.coverage || []).length > 0 && (
                  <div className="pt-gutter-xs border-t border-outline-subtle flex flex-col gap-1">
                    <p className="font-label text-label-sm text-on-surface-muted">
                      Component Coverage
                    </p>
                    {selectedPolicy.coverage.map((c, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span className="text-on-surface">{c.component}</span>
                        <span className="font-mono text-mono-sm text-secondary tabular-nums">
                          {c.durationMonths}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {(selectedPolicy.exclusions || []).length > 0 && (
                  <div className="pt-gutter-xs border-t border-outline-subtle flex flex-col gap-1">
                    <p className="font-label text-label-sm text-on-surface-muted">Exclusions</p>
                    <ul className="list-disc pl-4 text-on-surface-muted space-y-0.5">
                      {selectedPolicy.exclusions.map((ex, i) => (
                        <li key={i}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-muted">
                No active warranty policy is configured for this product yet.
              </p>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}
