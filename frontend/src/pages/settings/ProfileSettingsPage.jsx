import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usersApi } from '../../api/users.api';
import { authApi } from '../../api/auth.api';
import { businessesApi } from '../../api/businesses.api';
import { ROLE_LABELS } from '../../config/navigation';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';

export function ProfileSettingsPage() {
  const { user, memberships, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [phoneError, setPhoneError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  const savedPhoneInvalid = Boolean(user?.phone && !/^\d{10}$/.test(user.phone));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);

  const [inviteToken, setInviteToken] = useState('');
  const [inviteSaving, setInviteSaving] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState(null);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setPhone(user?.phone || '');
  }, [user?.fullName, user?.phone]);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileFeedback(null);
    setPhoneError('');
    if (fullName.trim().length < 2) {
      setProfileFeedback({ tone: 'error', message: 'Full name must be at least 2 characters.' });
      return;
    }
    if (phone !== '' && !/^\d{10}$/.test(phone)) {
      const msg = 'Phone number must contain exactly 10 numeric digits.';
      setPhoneError(msg);
      setProfileFeedback({ tone: 'error', message: msg });
      return;
    }
    if (savedPhoneInvalid && phone === '') {
      const msg = 'Please enter a valid 10-digit numeric phone number to replace your non-compliant saved phone number.';
      setPhoneError(msg);
      setProfileFeedback({ tone: 'error', message: msg });
      return;
    }

    setProfileSaving(true);
    try {
      await usersApi.updateMyProfile({ fullName: fullName.trim(), phone });
      await refreshProfile();
      setProfileFeedback({ tone: 'success', message: 'Profile updated successfully.' });
    } catch (err) {
      const fieldMsg = err.errors?.find((item) => item.field === 'phone')?.message;
      if (fieldMsg) setPhoneError(fieldMsg);
      setProfileFeedback({ tone: 'error', message: fieldMsg || err.message || 'Unable to update profile.' });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({ tone: 'error', message: 'Current password is required.' });
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setPasswordFeedback({
        tone: 'error',
        message: 'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ tone: 'error', message: 'New passwords do not match.' });
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      setPasswordFeedback({ tone: 'success', message: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const msg = err.errors?.[0]?.message || err.message || 'Unable to change password.';
      setPasswordFeedback({ tone: 'error', message: msg });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleAcceptInvite(e) {
    e.preventDefault();
    setInviteFeedback(null);
    if (!inviteToken.trim()) {
      setInviteFeedback({ tone: 'error', message: 'Please enter an invitation token.' });
      return;
    }
    setInviteSaving(true);
    try {
      const res = await businessesApi.acceptInvitation(inviteToken.trim());
      await refreshProfile();
      setInviteToken('');
      setInviteFeedback({
        tone: 'success',
        message: res.message || 'Invitation accepted.',
      });
    } catch (err) {
      setInviteFeedback({ tone: 'error', message: err.message || 'Unable to accept invitation.' });
    } finally {
      setInviteSaving(false);
    }
  }

  return (
    <AppShell breadcrumb="Profile & Account Settings">
      <section>
        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
          Profile &amp; Account Settings
        </h1>
        <p className="font-body text-body-md text-on-surface-muted mt-1">
          Manage your personal details, password security, and workspace memberships.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Profile Details Form */}
        <Card className="lg:col-span-7 flex flex-col gap-gutter-md">
          <CardHeader
            title="Personal Information"
            subtitle="Update your display name and contact phone number."
            action={<Badge tone={getToneForStatus(user?.accountStatus)}>{user?.accountStatus}</Badge>}
          />

          <form onSubmit={handleProfileSubmit} className="flex flex-col gap-gutter-md" noValidate>
            {savedPhoneInvalid && (
              <Alert tone="warning" title="Phone number update required">
                Your saved phone number ({user.phone}) does not match the required 10-digit format.
                Please enter 10 numeric digits below and save your profile.
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <Input
                id="profile-fullname"
                label="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <Input
                id="profile-email"
                label="Email address"
                type="email"
                value={user?.email || ''}
                disabled
                helperText="Email address is locked as your primary login identifier."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <Input
                id="profile-phone"
                label="Phone number"
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                }}
                placeholder="9876543210"
                helperText="Enter exactly 10 numeric digits (no spaces or symbols)."
                error={phoneError}
              />
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Platform role</span>
                <div className="px-gutter-md py-gutter-sm rounded bg-surface-sidebar border border-outline font-body text-body-md text-on-surface-muted">
                  {ROLE_LABELS[user?.role] || user?.role}
                </div>
              </div>
            </div>

            {profileFeedback && (
              <Alert tone={profileFeedback.tone}>{profileFeedback.message}</Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={profileSaving}>
                Save profile changes
              </Button>
            </div>
          </form>
        </Card>

        {/* Change Password Form */}
        <Card className="lg:col-span-5 flex flex-col gap-gutter-md">
          <CardHeader
            title="Password & Security"
            subtitle="Update your account password using the ClaimBack password policy."
          />

          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-gutter-md" noValidate>
            <Input
              id="current-password"
              label="Current password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <Input
              id="new-password"
              label="New password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 10 chars, letters, numbers & symbols"
              autoComplete="new-password"
              required
            />
            <Input
              id="confirm-new-password"
              label="Confirm new password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />

            {passwordFeedback && (
              <Alert tone={passwordFeedback.tone}>{passwordFeedback.message}</Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" variant="secondary" loading={passwordSaving}>
                Update password
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Memberships & Invitation Acceptance */}
      <Card className="flex flex-col gap-gutter-md">
        <CardHeader
          title="Business Memberships & Invitations"
          subtitle="Workspaces you belong to or accept a pending employee invitation token."
        />

        <Table
          rows={memberships}
          emptyTitle="No business memberships"
          emptyDescription="Customer accounts operate inside your Personal Vault unless invited into a business workspace."
          columns={[
            {
              key: 'business',
              label: 'Business',
              render: (m) => (
                <div>
                  <p className="font-title text-title-sm text-on-surface">
                    {m.business?.name || m.businessId}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {m.business?.businessType}
                  </p>
                </div>
              ),
            },
            { key: 'role', label: 'Workspace Role' },
            {
              key: 'membershipStatus',
              label: 'Membership Status',
              render: (m) => (
                <Badge tone={getToneForStatus(m.membershipStatus)}>{m.membershipStatus}</Badge>
              ),
            },
            {
              key: 'joinedAt',
              label: 'Joined',
              align: 'right',
              render: (m) => (
                <span className="tabular-nums text-on-surface-muted">
                  {m.joinedAt
                    ? new Date(m.joinedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : '—'}
                </span>
              ),
            },
          ]}
        />

        <form
          onSubmit={handleAcceptInvite}
          className="pt-gutter-md border-t border-outline-subtle flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm"
        >
          <Input
            id="accept-invite-token"
            label="Accept workspace invitation token"
            value={inviteToken}
            onChange={(e) => setInviteToken(e.target.value)}
            placeholder="Paste invitation token"
            containerClassName="flex-1"
            className="font-mono text-mono-sm"
          />
          <Button type="submit" variant="secondary" loading={inviteSaving}>
            Accept invitation
          </Button>
        </form>
        {inviteFeedback && <Alert tone={inviteFeedback.tone}>{inviteFeedback.message}</Alert>}
      </Card>
    </AppShell>
  );
}
