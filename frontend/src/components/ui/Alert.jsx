const ALERT_STYLES = {
  error: 'bg-error-container border-error/30 text-on-error-container',
  success: 'bg-success-container border-success/30 text-on-success-container',
  warning: 'bg-warning-container border-warning/30 text-on-warning-container',
  info: 'bg-primary-container border-outline text-on-primary-container',
};

const ALERT_ICONS = {
  error: 'error',
  success: 'check_circle',
  warning: 'warning',
  info: 'info',
};

export function Alert({ tone = 'info', title, children, className = '' }) {
  return (
    <div
      role="alert"
      className={`rounded p-gutter-sm border font-body text-body-sm flex items-start gap-gutter-sm ${ALERT_STYLES[tone] || ALERT_STYLES.info} ${className}`}
    >
      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
        {ALERT_ICONS[tone] || 'info'}
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-title text-title-sm">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
