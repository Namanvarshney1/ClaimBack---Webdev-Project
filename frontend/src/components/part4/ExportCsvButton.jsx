import { useState } from 'react';
import { Button } from '../ui/Button';
import { exportsApi } from '../../api/exports.api';

export function ExportCsvButton({
  resource,
  params = {},
  label = 'Export CSV',
  size = 'sm',
  variant = 'outline',
}) {
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function handleExport() {
    setExporting(true);
    setFeedback(null);
    try {
      const { filename } = await exportsApi.downloadCsv(resource, params);
      setFeedback({ type: 'success', text: `Downloaded ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.errors?.[0]?.message || err.message || 'CSV export failed.',
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant={variant}
        size={size}
        loading={exporting}
        onClick={handleExport}
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          download
        </span>
        <span>{label}</span>
      </Button>
      {feedback && (
        <span
          role="status"
          className={`font-label text-label-sm ${
            feedback.type === 'error' ? 'text-error' : 'text-secondary'
          }`}
        >
          {feedback.text}
        </span>
      )}
    </div>
  );
}
