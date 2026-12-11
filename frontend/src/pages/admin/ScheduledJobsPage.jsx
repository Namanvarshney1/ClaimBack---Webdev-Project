import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { Input } from '../../components/ui/Input';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { jobsApi } from '../../api/jobs.api';

function formatDateTime(value) {
  if (!value) return 'Never';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ScheduledJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [actionError, setActionError] = useState('');
  const [runningId, setRunningId] = useState('');
  const [savingId, setSavingId] = useState('');

  // Config drafts keyed by job id
  const [drafts, setDrafts] = useState({});
  const [simulationDate, setSimulationDate] = useState('');

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await jobsApi.list();
      const loaded = res.data?.jobs || [];
      setJobs(loaded);
      const nextDrafts = {};
      for (const j of loaded) {
        nextDrafts[j.id] = {
          enabled: Boolean(j.enabled),
          windowsText: (j.reminderWindows || [30, 7, 1]).join(', '),
          intervalSeconds: Math.round((j.intervalMs || 3600000) / 1000),
          batchSize: j.batchSize || 50,
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err.message || 'Unable to load scheduled jobs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  async function handleRunNow(jobId) {
    setRunningId(jobId);
    setBanner('');
    setActionError('');
    try {
      const payload = simulationDate ? { simulationDate } : {};
      const res = await jobsApi.runNow(jobId, payload);
      const summary = res.data?.summary;
      setBanner(
        `Job executed: processed ${summary?.processedCount ?? 0}, sent ${summary?.sentCount ?? 0} reminder(s), skipped ${summary?.skippedCount ?? 0}, failed ${summary?.failureCount ?? 0}.`
      );
      await loadJobs();
    } catch (err) {
      setActionError(err.errors?.[0]?.message || err.message || 'Failed to execute job.');
    } finally {
      setRunningId('');
    }
  }

  async function handleSaveConfig(jobId) {
    const draft = drafts[jobId];
    if (!draft) return;

    const windows = draft.windowsText
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 365);

    if (windows.length === 0) {
      setActionError('Enter at least one valid numeric reminder window (days before expiry).');
      return;
    }

    setSavingId(jobId);
    setBanner('');
    setActionError('');
    try {
      await jobsApi.updateConfig(jobId, {
        enabled: draft.enabled,
        reminderWindows: windows,
        intervalMs: Math.max(5, Number(draft.intervalSeconds || 60)) * 1000,
        batchSize: Math.max(1, Number(draft.batchSize || 50)),
      });
      setBanner('Scheduled job configuration saved.');
      await loadJobs();
    } catch (err) {
      setActionError(err.errors?.[0]?.message || err.message || 'Unable to save configuration.');
    } finally {
      setSavingId('');
    }
  }

  return (
    <AppShell breadcrumb="Scheduled Jobs">
      <div className="space-y-gutter-lg max-w-5xl">
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">
            Scheduled Jobs &amp; Warranty Reminders
          </h1>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            Monitor background job execution, adjust configurable reminder windows, and trigger idempotent reminder runs.
          </p>
        </div>

        {banner && <Alert tone="success">{banner}</Alert>}
        {actionError && <Alert tone="error">{actionError}</Alert>}
        {loading && <LoadingState label="Loading scheduled jobs..." />}
        {!loading && error && <ErrorState message={error} onRetry={loadJobs} />}

        {!loading && !error && jobs.map((job) => {
          const draft = drafts[job.id] || {};
          return (
            <Card key={job.id} title={job.name} subtitle={job.description}>
              <div className="space-y-gutter-md">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Badge tone={job.enabled ? 'success' : 'neutral'}>
                    {job.enabled ? 'Enabled' : 'Disabled'}
                  </Badge>
                  <Badge tone={getToneForStatus(job.lastResult === 'partial_failure' ? 'warning' : job.lastResult === 'success' ? 'Active' : job.lastResult)}>
                    Last result: {job.lastResult}
                  </Badge>
                  <span className="font-mono text-label-sm text-on-surface-muted">
                    Key: {job.jobKey}
                  </span>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md text-body-sm bg-surface-sidebar border border-outline-subtle rounded p-gutter-md">
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Last Run</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{formatDateTime(job.lastRunAt)}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Next Scheduled</dt>
                    <dd className="font-mono text-on-surface mt-0.5">{job.enabled ? formatDateTime(job.nextRunAt) : 'Disabled'}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Processed / Sent</dt>
                    <dd className="font-mono text-on-surface tabular-nums mt-0.5">
                      {job.lastProcessedCount} / {job.lastSentCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-label text-label-sm text-on-surface-muted">Skipped / Failed</dt>
                    <dd className="font-mono text-on-surface tabular-nums mt-0.5">
                      {job.lastSkippedCount} / {job.lastFailureCount}
                    </dd>
                  </div>
                </dl>

                {job.lastErrorSummary && (
                  <Alert tone="warning" title="Last Run Notice">
                    {job.lastErrorSummary}
                  </Alert>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-sm border-t border-outline-subtle">
                  <Input
                    id={`windows-${job.id}`}
                    label="Reminder Windows (days)"
                    value={draft.windowsText ?? ''}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [job.id]: { ...prev[job.id], windowsText: e.target.value },
                      }))
                    }
                    helperText="Comma separated e.g. 30, 7, 1"
                  />
                  <Input
                    id={`interval-${job.id}`}
                    label="Interval (seconds)"
                    type="number"
                    min={5}
                    value={draft.intervalSeconds ?? 3600}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [job.id]: { ...prev[job.id], intervalSeconds: e.target.value },
                      }))
                    }
                  />
                  <Input
                    id={`batch-${job.id}`}
                    label="Batch Size"
                    type="number"
                    min={1}
                    max={500}
                    value={draft.batchSize ?? 50}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [job.id]: { ...prev[job.id], batchSize: e.target.value },
                      }))
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm">
                  <label className="flex items-center gap-gutter-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.enabled)}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [job.id]: { ...prev[job.id], enabled: e.target.checked },
                        }))
                      }
                      className="accent-primary w-4 h-4"
                    />
                    <span className="font-body text-body-sm text-on-surface">Scheduler enabled</span>
                  </label>

                  <div className="flex flex-wrap items-end gap-gutter-sm">
                    <Input
                      id={`sim-date-${job.id}`}
                      label="Run Reference Date (optional)"
                      type="date"
                      value={simulationDate}
                      onChange={(e) => setSimulationDate(e.target.value)}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={savingId === job.id}
                      onClick={() => handleSaveConfig(job.id)}
                    >
                      Save Configuration
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={runningId === job.id}
                      onClick={() => handleRunNow(job.id)}
                    >
                      Run Job Now
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </AppShell>
  );
}
