import { Card } from '../ui/Card';
import { EmptyState } from '../ui/States';

const BAR_PALETTE = [
  'bg-primary',
  'bg-secondary',
  'bg-success',
  'bg-accent',
  'bg-error/85',
];

export function HorizontalBarList({ title, subtitle, counts = {}, emptyLabel = 'No records in selected range.' }) {
  const entries = Object.entries(counts || {}).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(1, ...entries.map(([, val]) => val));

  return (
    <Card title={title} subtitle={subtitle}>
      {entries.length === 0 ? (
        <EmptyState icon="bar_chart" title="No breakdown data" description={emptyLabel} />
      ) : (
        <div className="space-y-gutter-sm">
          {entries.map(([label, value], idx) => (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-on-surface truncate">{label}</span>
                <span className="font-mono text-label-sm text-on-surface-muted tabular-nums shrink-0">
                  {value}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-surface-sidebar border border-outline-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full ${BAR_PALETTE[idx % BAR_PALETTE.length]} transition-all duration-300`}
                  style={{ width: `${Math.max(4, Math.round((value / maxVal) * 100))}%` }}
                  title={`${label}: ${value}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function GroupedTrendBars({
  title,
  subtitle,
  series = [],
  primaryKey = 'approved',
  primaryLabel = 'Approved / Verified',
  secondaryKey = 'rejected',
  secondaryLabel = 'Rejected / Declined',
  totalKey = 'total',
  totalLabel = 'Total',
  emptyLabel = 'No time-series events recorded for this period.',
}) {
  const maxTotal = Math.max(1, ...series.map((item) => item[totalKey] || 0));

  return (
    <Card title={title} subtitle={subtitle}>
      {series.length === 0 ? (
        <EmptyState icon="show_chart" title="No trend data" description={emptyLabel} />
      ) : (
        <div className="space-y-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-md text-label-sm">
            <span className="inline-flex items-center gap-1.5 text-on-surface">
              <span className="w-2.5 h-2.5 rounded-sm bg-primary" aria-hidden="true" />
              <span>{totalLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-on-surface">
              <span className="w-2.5 h-2.5 rounded-sm bg-success" aria-hidden="true" />
              <span>{primaryLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-on-surface-muted">
              <span className="w-2.5 h-2.5 rounded-sm bg-error" aria-hidden="true" />
              <span>{secondaryLabel}</span>
            </span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[320px] grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-gutter-sm items-end h-44 pt-gutter-md border-b border-outline-subtle pb-gutter-sm">
              {series.slice(-8).map((bucket) => {
                const totalVal = bucket[totalKey] || 0;
                const primVal = bucket[primaryKey] || 0;
                const secVal = bucket[secondaryKey] || 0;
                const hTotal = totalVal > 0 ? Math.max(10, Math.round((totalVal / maxTotal) * 100)) : 4;
                const hPrim = primVal > 0 ? Math.max(8, Math.round((primVal / maxTotal) * 100)) : 0;
                const hSec = secVal > 0 ? Math.max(8, Math.round((secVal / maxTotal) * 100)) : 0;

                return (
                  <div
                    key={bucket.period}
                    className="flex flex-col items-center gap-gutter-xs h-full justify-end"
                  >
                    <span className="font-mono text-label-sm text-on-surface tabular-nums">
                      {totalVal}
                    </span>
                    <div className="w-full max-w-[44px] h-28 flex items-end justify-center gap-1">
                      <div
                        className="w-2.5 bg-primary rounded-t-sm"
                        style={{ height: `${hTotal}%` }}
                        title={`${bucket.period} ${totalLabel}: ${totalVal}`}
                      />
                      {hPrim > 0 && (
                        <div
                          className="w-2.5 bg-success rounded-t-sm"
                          style={{ height: `${hPrim}%` }}
                          title={`${bucket.period} ${primaryLabel}: ${primVal}`}
                        />
                      )}
                      {hSec > 0 && (
                        <div
                          className="w-2.5 bg-error rounded-t-sm"
                          style={{ height: `${hSec}%` }}
                          title={`${bucket.period} ${secondaryLabel}: ${secVal}`}
                        />
                      )}
                    </div>
                    <span className="font-mono text-label-sm text-on-surface-muted text-center truncate max-w-full">
                      {bucket.period}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
