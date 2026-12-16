const TONES = {
  success: {
    container: 'bg-success-container text-on-success-container border-success/25',
    dot: 'bg-success',
  },
  warning: {
    container: 'bg-warning-container text-on-warning-container border-warning/25',
    dot: 'bg-warning',
  },
  error: {
    container: 'bg-error-container text-on-error-container border-error/25',
    dot: 'bg-error',
  },
  primary: {
    container: 'bg-primary-container text-on-primary-container border-outline',
    dot: 'bg-secondary',
  },
  neutral: {
    container: 'bg-surface-elevated text-on-surface-muted border-outline',
    dot: 'bg-on-surface-muted',
  },
};

export function getToneForStatus(status) {
  const s = String(status || '').toLowerCase();
  if (['active', 'approved', 'resolved', 'verified', 'accepted', 'eligible', 'repair completed', 'repaired', 'completed', 'valid'].includes(s)) return 'success';
  if (['pending', 'pending verification', 'under review', 'review', 'expiring', 'more information required', 'on hold', 'requires manual review', 'awaiting parts', 'inspection pending', 'assigned', 'warning'].includes(s)) return 'warning';
  if (['suspended', 'deactivated', 'revoked', 'rejected', 'expired', 'declined', 'unable to repair', 'not eligible', 'assignment cancelled', 'cancelled', 'voided', 'failed'].includes(s)) return 'error';
  if (['repairing', 'in service', 'service assigned', 'submitted', 'inspection in progress', 'repair in progress', 'replacement recommended'].includes(s)) return 'primary';
  if (['retired', 'inactive', 'closed', 'idle', 'skipped'].includes(s)) return 'neutral';
  return 'neutral';
}

export function Badge({ tone = 'neutral', showDot = true, className = '', children }) {
  const style = TONES[tone] || TONES.neutral;

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-full border font-label text-label-sm shrink-0 ${style.container} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
