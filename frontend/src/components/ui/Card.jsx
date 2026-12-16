export function Card({ title, subtitle, action, className = '', padding = 'p-gutter-lg', children }) {
  return (
    <section className={`bg-surface-card border border-outline rounded-md ${padding} ${className}`}>
      {(title || subtitle || action) && (
        <CardHeader title={title} subtitle={subtitle} action={action} className="mb-gutter-md" />
      )}
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <header className={`flex flex-wrap items-center justify-between gap-gutter-sm ${className}`}>
      <div>
        {title && <h2 className="font-headline text-headline-sm text-on-surface">{title}</h2>}
        {subtitle && <p className="font-body text-body-sm text-on-surface-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
