import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext';
import { AuthSplitLayout } from './AuthSplitLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@claimback.demo' },
  { label: 'Manufacturer', email: 'manufacturer@novatech.demo' },
  { label: 'Retailer', email: 'retailer@circuitlane.demo' },
  { label: 'Service Center', email: 'service@apexrepair.demo' },
  { label: 'Super Admin', email: 'admin@claimback.demo' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address to continue.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await login({ email: trimmedEmail, password, rememberMe });
      const redirectTo =
        location.state?.from?.pathname || getDashboardPathForRole(session.user.role);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to sign in with those credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoAccount(demoEmail) {
    setEmail(demoEmail);
    setPassword('ClaimBack@2026');
    setErrorMsg('');
    setInfoMsg('');
  }

  return (
    <AuthSplitLayout
      leftContent={
        <>
          <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-primary-container border border-outline w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
            <span className="font-label text-label-sm text-on-primary-container">
              Multi-Tenant Warranty Platform
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            One verified ledger for every product warranty.
          </h1>
          <p className="font-body text-body-md text-on-surface-muted text-pretty">
            Connect customers, manufacturers, retailers, and authorized service centers with
            transparent claim tracking and digital warranty verification.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-md border-t border-outline-subtle">
            <div className="bg-surface-card border border-outline rounded p-gutter-md">
              <p className="font-headline text-headline-sm text-on-surface tabular-nums">99.98%</p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Verified serial &amp; invoice uptime
              </p>
            </div>
            <div className="bg-surface-card border border-outline rounded p-gutter-md">
              <p className="font-headline text-headline-sm text-on-surface tabular-nums">4.2 days</p>
              <p className="font-body text-body-sm text-on-surface-muted">
                Median claim resolution SLA
              </p>
            </div>
          </div>
        </>
      }
      leftFooter={
        <div className="flex items-center justify-between text-on-surface-muted">
          <span className="font-body text-body-sm">SOC 2 Type II · End-to-end encrypted</span>
          <span className="font-mono text-mono-sm text-on-surface-muted">v2.4</span>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col gap-gutter-md">
        <div className="bg-surface-card border border-outline rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-on-surface">
              Sign in to your account
            </h2>
            <p className="font-body text-body-md text-on-surface-muted">
              Access your customer vault or business workspace.
            </p>
          </header>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
            <Input
              id="login-email"
              label="Email address"
              type="email"
              icon="mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              inputMode="email"
              autoComplete="email"
              required
            />

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="font-label text-label-md text-on-surface">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="login-password"
                type="password"
                icon="lock"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            <div className="flex items-center justify-between pt-gutter-xs">
              <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded-sm bg-surface border-outline text-primary focus:ring-secondary focus:ring-offset-0"
                />
                <span className="font-body text-body-sm text-on-surface-muted">
                  Keep me signed in for 30 days
                </span>
              </label>
            </div>

            {errorMsg && <Alert tone="error">{errorMsg}</Alert>}
            {infoMsg && <Alert tone="info">{infoMsg}</Alert>}

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              Sign in
            </Button>

            <div className="relative flex items-center py-gutter-xs">
              <div className="flex-grow border-t border-outline-subtle" />
              <span className="font-label text-label-sm text-on-surface-muted px-gutter-sm">
                or continue with
              </span>
              <div className="flex-grow border-t border-outline-subtle" />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() =>
                setInfoMsg('Enterprise SSO is out of scope for Release 1 (per SRS Section 2.2). Use standard credentials below.')
              }
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                passkey
              </span>
              <span>Sign in with Enterprise SSO</span>
            </Button>
          </form>

          <footer className="pt-gutter-md border-t border-outline-subtle flex items-center justify-center gap-gutter-xs">
            <span className="font-body text-body-sm text-on-surface-muted">New to ClaimBack?</span>
            <Link
              to="/register"
              className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              Create an account
            </Link>
          </footer>
        </div>

        {/* Restrained Demo Quick-Fill Bar */}
        <div className="bg-surface-sidebar border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-muted">
              Demo role quick-fill (in-memory Part 1 store)
            </span>
            <span className="font-mono text-mono-sm text-on-surface-muted">ClaimBack@2026</span>
          </div>
          <div className="flex flex-wrap gap-gutter-xs">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => fillDemoAccount(acct.email)}
                className="px-gutter-sm py-1 rounded bg-surface-card border border-outline text-label-sm font-label text-secondary hover:border-secondary hover:text-on-surface transition-colors duration-state-change cursor-pointer"
              >
                {acct.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
