import { useId, useRef, useState } from 'react';
import { filesApi } from '../../api/files.api';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { InvoicePreviewButton } from '../part2/InvoicePreviewButton';

export function EvidenceUploader({
  files = [],
  onChange,
  label = 'Supporting Evidence (Images or PDF, max 5 MB each)',
  maxFiles = 5,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFileSelect(event) {
    const selected = Array.from(event.target.files || []);
    if (inputRef.current) inputRef.current.value = '';
    if (selected.length === 0) return;

    if (files.length + selected.length > maxFiles) {
      setError(`You can attach up to ${maxFiles} evidence files.`);
      return;
    }

    setError('');
    setUploading(true);
    const nextFiles = [...files];
    try {
      for (const file of selected) {
        const res = await filesApi.uploadClaimEvidence(file);
        if (res.data?.file) {
          nextFiles.push(res.data.file);
        }
      }
    } catch (err) {
      setError(err.errors?.[0]?.message || err.message || 'Failed to upload supporting evidence.');
    } finally {
      if (nextFiles.length !== files.length) {
        onChange?.(nextFiles);
      }
      setUploading(false);
    }
  }

  async function handleRemove(fileId) {
    const target = files.find((f) => f.id === fileId);
    onChange?.(files.filter((f) => f.id !== fileId));
    if (target && !target.claimId && !target.registeredProductId) {
      filesApi.deleteFile(fileId).catch(() => {});
    }
  }

  return (
    <div className="space-y-gutter-sm">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <span className="font-label text-label-md text-on-surface">{label}</span>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            multiple
            onChange={handleFileSelect}
            className="sr-only"
            id={inputId}
            data-testid="evidence-upload-input"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={uploading}
            disabled={files.length >= maxFiles}
            onClick={() => inputRef.current?.click()}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              upload_file
            </span>
            <span>Attach Evidence</span>
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {files.length > 0 && (
        <ul className="space-y-gutter-xs">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-gutter-sm bg-surface-elevated border border-outline rounded px-gutter-md py-gutter-sm"
            >
              <div className="min-w-0">
                <p className="font-body text-body-sm text-on-surface truncate">
                  {file.originalFileName}
                </p>
                <p className="font-mono text-label-sm text-on-surface-muted">
                  {file.mimeType} · {((file.fileSize || 0) / 1024).toFixed(1)} KB
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <InvoicePreviewButton invoice={file} label="Preview" icon="attachment" />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(file.id)}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
