import { Button } from './Button';

export function LoadingState({ label = 'Loading workspace...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-gutter-xl gap-gutter-sm text-on-surface-muted">
      <span
        className="w-6 h-6 rounded-full border-2 border-secondary border-t-transparent animate-spin"
        aria-hidden="true"
      />
      <p className="font-body text-body-sm">{label}</p>
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title = 'Nothing here yet', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-gutter-xl text-center gap-gutter-sm max-w-md mx-auto">
      <div className="w-10 h-10 rounded bg-surface-elevated border border-outline flex items-center justify-center text-on-surface-muted">
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          {icon}
        </span>
      </div>
      <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
      {description && <p className="font-body text-body-sm text-on-surface-muted">{description}</p>}
      {action && <div className="mt-gutter-xs">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div className="bg-surface-card border border-error/30 rounded-md p-gutter-lg flex flex-col items-center text-center gap-gutter-sm">
      <div className="w-10 h-10 rounded bg-error-container border border-error/30 flex items-center justify-center text-error">
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          error_outline
        </span>
      </div>
      <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
      {message && <p className="font-body text-body-sm text-on-surface-muted max-w-md">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-gutter-xs">
          Try again
        </Button>
      )}
    </div>
  );
}

export function PermissionDeniedState({
  title = 'Access restricted',
  message = 'Your current role does not have permission to view this section.',
  action,
}) {
  return (
    <div className="bg-surface-card border border-outline rounded-md p-gutter-xl flex flex-col items-center text-center gap-gutter-sm max-w-lg mx-auto my-gutter-xl">
      <div className="w-11 h-11 rounded bg-warning-container border border-warning/30 flex items-center justify-center text-warning">
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          lock
        </span>
      </div>
      <h2 className="font-headline text-headline-sm text-on-surface">{title}</h2>
      <p className="font-body text-body-md text-on-surface-muted">{message}</p>
      {action && <div className="mt-gutter-sm">{action}</div>}
    </div>
  );
}
