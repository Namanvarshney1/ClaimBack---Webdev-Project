import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../api/auth.api';
import { AuthSplitLayout } from './AuthSplitLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessData(null);

    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setSuccessData({
        message: res.message,
        tokenPreview: res.data?.resetTokenPreview || null,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      leftContent={
        <>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            Account recovery with session protection.
          </h1>
          <p className="font-body text-body-md text-on-surface-muted text-pretty">
            Resetting your password invalidates existing refresh sessions across all devices to
            keep your warranty records and invoices secure.
          </p>
        </>
      }
      leftFooter={
        <span className="font-body text-body-sm text-on-surface-muted">
          Protected by short-lived cryptographic reset tokens
        </span>
      }
    >
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
        <header className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">Reset your password</h2>
          <p className="font-body text-body-md text-on-surface-muted">
            Enter your account email address to receive reset instructions.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          <Input
            id="forgot-email"
            label="Email address"
            type="email"
            icon="mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />

          {errorMsg && <Alert tone="error">{errorMsg}</Alert>}

          {successData && (
            <Alert tone="success" title="Reset request processed">
              <p>{successData.message}</p>
              {successData.tokenPreview && (
                <div className="mt-gutter-sm p-gutter-sm rounded bg-surface border border-outline">
                  <p className="font-label text-label-sm text-on-surface-muted">
                    Development reset token preview:
                  </p>
                  <p className="font-mono text-mono-sm text-secondary break-all mt-1">
                    {successData.tokenPreview}
                  </p>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(successData.tokenPreview)}`}
                    className="inline-block mt-gutter-xs font-label text-label-md text-secondary underline"
                  >
                    Continue to reset password →
                  </Link>
                </div>
              )}
            </Alert>
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Send reset instructions
          </Button>
        </form>

        <footer className="pt-gutter-md border-t border-outline-subtle flex items-center justify-between">
          <Link
            to="/login"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            ← Back to sign in
          </Link>
          <Link
            to="/reset-password"
            className="font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
          >
            Have a reset token?
          </Link>
        </footer>
      </div>
    </AuthSplitLayout>
  );
}
