import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext';
import { AuthSplitLayout } from './AuthSplitLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const ROLE_OPTIONS = [
  {
    id: 'customer',
    label: 'Customer',
    icon: 'person',
    subtitle: 'Personal products & claims',
  },
  {
    id: 'manufacturer',
    label: 'Manufacturer',
    icon: 'precision_manufacturing',
    subtitle: 'Catalogs, policies & approvals',
  },
  {
    id: 'retailer',
    label: 'Retailer',
    icon: 'storefront',
    subtitle: 'Purchase verification',
  },
  {
    id: 'service_center',
    label: 'Service Center',
    icon: 'build',
    subtitle: 'Inspections & repairs',
  },
];

function evaluatePasswordStrength(password) {
  let score = 0;
  if (password.length >= 10) score += 1;
  if (/[A-Za-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState('customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const passwordScore = useMemo(() => evaluatePasswordStrength(password), [password]);
  const isCustomer = selectedRole === 'customer';

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setFieldErrors({});

    if (!isCustomer) {
      setErrorMsg(
        'Business workspaces (Manufacturer, Retailer, Service Center) are provisioned by administrators or via workspace invitations per SRS FR-AUTH-03.'
      );
      return;
    }

    const errors = {};
    if (fullName.trim().length < 2) errors.fullName = 'Full name must be at least 2 characters.';
    if (!email.trim() || !email.includes('@')) errors.email = 'Please provide a valid email address.';
    if (phone !== '' && !/^\d{10}$/.test(phone)) {
      errors.phone = 'Phone number must contain exactly 10 numeric digits.';
    }
    if (passwordScore < 4) {
      errors.password = 'Use at least 10 characters with a mix of letters, numbers, and symbols.';
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (!agreedTerms) {
      errors.terms = 'Please accept the Terms of Service and Privacy Policy.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const session = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        phone,
        password,
      });
      navigate(getDashboardPathForRole(session.user.role), { replace: true });
    } catch (err) {
      if (Array.isArray(err.errors) && err.errors.length > 0) {
        const mapped = {};
        err.errors.forEach((item) => {
          mapped[item.field] = item.message;
        });
        setFieldErrors(mapped);
      }
      setErrorMsg(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      leftContent={
        <>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            Built for every participant in the warranty lifecycle.
          </h1>
          <p className="font-body text-body-md text-on-surface-muted text-pretty">
            Whether you are protecting personal devices or orchestrating enterprise claim approvals
            across service centers, ClaimBack keeps every record auditable.
          </p>

          <ul className="flex flex-col gap-gutter-md pt-gutter-sm">
            <li className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[18px] text-success mt-0.5" aria-hidden="true">
                check_circle
              </span>
              <div>
                <p className="font-title text-title-sm text-on-surface">Digital Warranty Passes</p>
                <p className="font-body text-body-sm text-on-surface-muted">
                  QR-verified coverage cards with invoice retention.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[18px] text-success mt-0.5" aria-hidden="true">
                check_circle
              </span>
              <div>
                <p className="font-title text-title-sm text-on-surface">Automated Eligibility Checks</p>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Policy-aware routing between retailers and repair hubs.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[18px] text-success mt-0.5" aria-hidden="true">
                check_circle
              </span>
              <div>
                <p className="font-title text-title-sm text-on-surface">Real-Time Repair Timelines</p>
                <p className="font-body text-body-sm text-on-surface-muted">
                  End-to-end visibility from inspection to resolution.
                </p>
              </div>
            </li>
          </ul>
        </>
      }
      leftFooter={
        <span className="font-body text-body-sm text-on-surface-muted">
          Need enterprise onboarding? Contact sales@claimback.io
        </span>
      }
    >
      <div className="w-full max-w-lg bg-surface-card border border-outline rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
        <header className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Create your ClaimBack account
          </h2>
          <p className="font-body text-body-md text-on-surface-muted">
            Select your account type to configure your workspace.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          {/* Role Selector */}
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Account role</span>
            <div className="grid grid-cols-2 gap-gutter-sm" role="radiogroup" aria-label="Account role">
              {ROLE_OPTIONS.map((role) => {
                const active = selectedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setSelectedRole(role.id);
                      setErrorMsg('');
                    }}
                    className={`text-left p-gutter-sm rounded border transition-colors duration-state-change cursor-pointer ${
                      active
                        ? 'bg-surface-elevated border-secondary text-on-surface'
                        : 'bg-surface border-outline text-on-surface hover:border-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-title text-title-sm">{role.label}</span>
                      <span
                        className={`material-symbols-outlined text-[16px] ${
                          active ? 'text-secondary' : 'text-on-surface-muted'
                        }`}
                        aria-hidden="true"
                      >
                        {role.icon}
                      </span>
                    </div>
                    <span className="font-body text-body-sm text-on-surface-muted block mt-0.5">
                      {role.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!isCustomer ? (
            <Alert tone="info" title="Administrator-provisioned onboarding">
              <p className="mt-1">
                Per ClaimBack Release 1 requirements, Manufacturer, Retailer, and Service Center
                workspaces are provisioned by a Platform Administrator, and team members join via an
                administrator invitation.
              </p>
              <div className="mt-gutter-sm flex flex-wrap gap-gutter-sm">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-surface-elevated border border-outline text-label-md text-on-surface hover:border-secondary"
                >
                  Sign in with workspace account
                </Link>
              </div>
            </Alert>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <Input
                  id="reg-fullname"
                  label="Full name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Maya Lin"
                  error={fieldErrors.fullName}
                  required
                />
                <Input
                  id="reg-email"
                  label="Email address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  inputMode="email"
                  error={fieldErrors.email}
                  required
                />
              </div>

              <Input
                id="reg-phone"
                label="Phone number (optional)"
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                helperText="Optional. If provided, enter exactly 10 numeric digits."
                error={fieldErrors.phone}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <Input
                  id="reg-password"
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 10 characters"
                  autoComplete="new-password"
                  error={fieldErrors.password}
                  required
                />
                <Input
                  id="reg-confirm-password"
                  label="Confirm password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  error={fieldErrors.confirmPassword}
                  required
                />
              </div>

              {/* Password Strength Bar */}
              <div className="flex flex-col gap-gutter-xs">
                <div className="grid grid-cols-4 gap-gutter-xs">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`h-1 rounded-full ${
                        passwordScore >= step
                          ? passwordScore >= 4
                            ? 'bg-success'
                            : 'bg-warning'
                          : 'bg-outline'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Use at least 10 characters with a mix of letters, numbers, and symbols.
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                <label className="inline-flex items-start gap-gutter-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded-sm bg-surface border-outline text-primary focus:ring-secondary focus:ring-offset-0"
                  />
                  <span className="font-body text-body-sm text-on-surface-muted">
                    I agree to ClaimBack&apos;s{' '}
                    <span className="text-secondary underline">Terms of Service</span> and{' '}
                    <span className="text-secondary underline">Privacy Policy</span>.
                  </span>
                </label>
                {fieldErrors.terms && (
                  <span className="font-body text-body-sm text-error" role="alert">
                    {fieldErrors.terms}
                  </span>
                )}
              </div>

              {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

              <Button type="submit" size="lg" loading={submitting} className="w-full">
                Create Account
              </Button>
            </>
          )}
        </form>

        <footer className="pt-gutter-md border-t border-outline-subtle flex items-center justify-center gap-gutter-xs">
          <span className="font-body text-body-sm text-on-surface-muted">
            Already have an account?
          </span>
          <Link
            to="/login"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            Sign in
          </Link>
        </footer>
      </div>
    </AuthSplitLayout>
  );
}
