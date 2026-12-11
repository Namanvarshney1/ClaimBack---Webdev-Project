import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../../api/auth.api';
import { AuthSplitLayout } from './AuthSplitLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!token.trim()) {
      setErrorMsg('Reset token is required.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.resetPassword({
        token: token.trim(),
        newPassword,
      });
      setSuccessMsg(res.message);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const detail = err.errors?.[0]?.message || err.message;
      setErrorMsg(detail || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      leftContent={
        <>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            Choose a strong new password.
          </h1>
          <p className="font-body text-body-md text-on-surface-muted text-pretty">
            Use at least 10 characters combining letters, numbers, and symbols.
          </p>
        </>
      }
      leftFooter={
        <span className="font-body text-body-sm text-on-surface-muted">
          ClaimBack Authentication Security
        </span>
      }
    >
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
        <header className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">Set new password</h2>
          <p className="font-body text-body-md text-on-surface-muted">
            Paste your reset token and enter your new password.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          <Input
            id="reset-token"
            label="Reset token"
            type="text"
            icon="key"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste reset token"
            className="font-mono text-mono-sm"
            required
          />
          <Input
            id="reset-new-password"
            label="New password"
            type="password"
            icon="lock"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 10 characters"
            autoComplete="new-password"
            required
          />
          <Input
            id="reset-confirm-password"
            label="Confirm new password"
            type="password"
            icon="lock"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            autoComplete="new-password"
            required
          />

          {errorMsg && <Alert tone="error">{errorMsg}</Alert>}
          {successMsg && (
            <Alert tone="success">
              <p>{successMsg}</p>
              <Link to="/login" className="inline-block mt-gutter-xs font-label text-label-md underline">
                Go to sign in →
              </Link>
            </Alert>
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Reset password
          </Button>
        </form>

        <footer className="pt-gutter-md border-t border-outline-subtle flex items-center justify-center">
          <Link
            to="/login"
            className="font-label text-label-md text-secondary hover:text-on-surface transition-colors duration-state-change"
          >
            Back to sign in
          </Link>
        </footer>
      </div>
    </AuthSplitLayout>
  );
}
