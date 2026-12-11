import { useEffect } from 'react';

export function Modal({ open, onClose, title, subtitle, children, footer, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-[#0B0E0C]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-surface-card border border-outline rounded-lg popover-shadow flex flex-col max-h-[90vh] overflow-hidden`}
      >
        <header className="px-gutter-lg py-gutter-md border-b border-outline flex items-start justify-between gap-gutter-md">
          <div>
            <h2 id="modal-title" className="font-headline text-headline-sm text-on-surface">
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-body-sm text-on-surface-muted mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors duration-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg overflow-y-auto flex-1">{children}</div>

        {footer && (
          <footer className="px-gutter-lg py-gutter-md border-t border-outline bg-surface-sidebar/60 flex items-center justify-end gap-gutter-sm">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
