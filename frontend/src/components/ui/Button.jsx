import { forwardRef } from 'react';

const VARIANTS = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-hover border border-transparent',
  secondary:
    'bg-surface-elevated text-on-surface-elevated border border-outline hover:border-secondary',
  outline:
    'bg-surface-card text-on-surface border border-outline hover:border-secondary',
  ghost:
    'bg-transparent text-secondary hover:bg-surface-elevated border border-transparent',
  danger:
    'bg-error-container text-on-error-container border border-error/30 hover:border-error',
  icon:
    'bg-surface-card text-on-surface border border-outline hover:border-secondary',
};

const SIZES = {
  sm: 'px-gutter-sm py-1 text-label-md',
  md: 'px-gutter-md py-2 text-label-lg',
  lg: 'px-gutter-md py-2.5 text-label-lg',
  icon: 'w-9 h-9 p-0',
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    className = '',
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-gutter-sm rounded font-label transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && (
        <span
          className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
});
