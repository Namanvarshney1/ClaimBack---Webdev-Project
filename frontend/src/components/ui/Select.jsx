import { forwardRef } from 'react';

export const Select = forwardRef(function Select(
  { label, id, error, options = [], className = '', containerClassName = '', children, ...props },
  ref
) {
  return (
    <div className={`flex flex-col gap-gutter-xs ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className="font-label text-label-md text-on-surface">
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        className={`w-full px-gutter-md py-gutter-sm rounded bg-surface border ${
          error ? 'border-error focus:border-error focus:ring-error' : 'border-outline focus:border-secondary focus:ring-secondary'
        } text-on-surface font-body text-body-md focus:outline-none focus:ring-1 transition-colors duration-state-change ${className}`}
        {...props}
      >
        {options.length > 0
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {error && (
        <span className="font-body text-body-sm text-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
});
