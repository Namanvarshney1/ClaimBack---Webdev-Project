import { forwardRef, useState } from 'react';

export const Input = forwardRef(function Input(
  {
    label,
    id,
    type = 'text',
    icon,
    error,
    helperText,
    rightElement,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className={`flex flex-col gap-gutter-xs ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className="font-label text-label-md text-on-surface">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <span
            className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3 pointer-events-none"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          className={`w-full ${icon ? 'pl-10' : 'px-gutter-md'} ${
            isPassword || rightElement ? 'pr-10' : 'pr-gutter-md'
          } py-gutter-sm rounded bg-surface border ${
            error ? 'border-error focus:border-error focus:ring-error' : 'border-outline focus:border-secondary focus:ring-secondary'
          } text-on-surface placeholder-on-surface-muted/60 font-body text-body-md focus:outline-none focus:ring-1 transition-colors duration-state-change ${className}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 text-on-surface-muted hover:text-on-surface transition-colors duration-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showPassword ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        )}
        {!isPassword && rightElement}
      </div>
      {error && (
        <span className="font-body text-body-sm text-error" role="alert">
          {error}
        </span>
      )}
      {!error && helperText && (
        <span className="font-body text-body-sm text-on-surface-muted">{helperText}</span>
      )}
    </div>
  );
});
