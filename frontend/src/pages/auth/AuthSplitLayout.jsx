import { Link } from 'react-router-dom';

export function AuthSplitLayout({ leftContent, leftFooter, children }) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface text-on-surface">
      {/* Left Brand & Trust Column */}
      <aside className="lg:col-span-5 bg-surface-sidebar border-b lg:border-b-0 lg:border-r border-outline p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-xl">
        <Link to="/login" className="flex items-center gap-gutter-sm w-fit">
          <div className="w-9 h-9 rounded bg-primary-container border border-outline flex items-center justify-center text-secondary">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              verified_user
            </span>
          </div>
          <div>
            <span className="font-headline text-title-lg text-on-surface block">ClaimBack</span>
            <span className="font-label text-label-sm text-on-surface-muted block">
              Track. Claim. Relax.
            </span>
          </div>
        </Link>

        <div className="flex flex-col gap-gutter-lg max-w-md my-auto py-gutter-lg">
          {leftContent}
        </div>

        <div className="pt-gutter-md border-t border-outline-subtle">{leftFooter}</div>
      </aside>

      {/* Right Form Column */}
      <main className="lg:col-span-7 bg-surface p-gutter-md sm:p-gutter-lg lg:p-gutter-xl flex items-center justify-center">
        {children}
      </main>
    </div>
  );
}
