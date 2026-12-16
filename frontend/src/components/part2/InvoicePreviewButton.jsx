import { useEffect, useState } from 'react';
import { filesApi } from '../../api/files.api';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Alert } from '../ui/Alert';

export function InvoicePreviewButton({
  invoice,
  label = 'View Invoice',
  icon = 'receipt_long',
  emptyText = 'No invoice attached',
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState('');
  const [mimeType, setMimeType] = useState('');

  useEffect(() => {
    return () => {
      if (blobUrl) {
        const toRevoke = blobUrl;
        setTimeout(() => URL.revokeObjectURL(toRevoke), 1500);
      }
    };
  }, [blobUrl]);

  async function handleOpen() {
    if (!invoice?.id) return;
    setOpen(true);
    setError('');
    setLoading(true);
    try {
      const { blob, mimeType: mt } = await filesApi.downloadInvoiceBlob(invoice.id);
      const nextUrl = URL.createObjectURL(blob);
      setBlobUrl(nextUrl);
      setMimeType(mt);
    } catch (err) {
      setError(err.message || 'Unable to load invoice file.');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setOpen(false);
    setBlobUrl('');
  }

  if (!invoice) {
    return <span className="font-body text-body-sm text-on-surface-muted">{emptyText}</span>;
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={handleOpen}>
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {icon}
        </span>
        <span>{label}</span>
      </Button>

      <Modal
        open={open}
        onClose={handleClose}
        title={invoice.originalFileName || 'Purchase Invoice'}
        subtitle={`${invoice.mimeType || 'Document'} · ${((invoice.fileSize || 0) / 1024).toFixed(1)} KB`}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex gap-gutter-sm">
            {blobUrl && (
              <a
                href={blobUrl}
                download={invoice.originalFileName || 'invoice'}
                className="inline-flex items-center px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover"
              >
                Download
              </a>
            )}
            <Button variant="secondary" size="sm" onClick={handleClose}>
              Close
            </Button>
          </div>
        }
      >
        {loading && (
          <p className="font-body text-body-sm text-on-surface-muted py-gutter-lg text-center">
            Fetching authorized invoice document...
          </p>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {!loading && !error && blobUrl && (
          <div className="rounded bg-surface border border-outline overflow-hidden">
            {mimeType.startsWith('image/') ? (
              <img
                src={blobUrl}
                alt={invoice.originalFileName}
                className="max-h-[60vh] w-full object-contain mx-auto"
              />
            ) : (
              <iframe
                title={invoice.originalFileName}
                src={blobUrl}
                className="w-full h-[60vh] bg-surface"
              />
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
