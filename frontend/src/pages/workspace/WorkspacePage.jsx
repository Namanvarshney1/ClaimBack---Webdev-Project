import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { businessesApi } from '../../api/businesses.api';
import { AppShell } from '../../components/layout/AppShell';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Badge, getToneForStatus } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';

const MEMBERSHIP_ROLE_OPTIONS = [
  { value: 'Business Admin', label: 'Business Admin' },
  { value: 'Operations Manager', label: 'Operations Manager' },
  { value: 'Claim Reviewer', label: 'Claim Reviewer' },
  { value: 'Service Technician', label: 'Service Technician' },
  { value: 'Member', label: 'Member' },
];

export function WorkspacePage() {
  const { activeBusiness, memberships, refreshProfile } = useAuth();
  const currentMembership = memberships.find((m) => m.businessId === activeBusiness?.id);
  const isAdmin = currentMembership?.role === 'Business Admin';
  const isManufacturer = activeBusiness?.businessType === 'Manufacturer';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bizForm, setBizForm] = useState({
    name: '',
    email: '',
    phone: '',
    country: '',
    registrationDetails: '',
  });
  const [bizSaving, setBizSaving] = useState(false);
  const [bizFeedback, setBizFeedback] = useState(null);

  const [members, setMembers] = useState([]);
  const [memberFeedback, setMemberFeedback] = useState(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [relationships, setRelationships] = useState([]);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'Member' });
  const [inviteSaving, setInviteSaving] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [latestInvitePreview, setLatestInvitePreview] = useState('');

  const [relModalOpen, setRelModalOpen] = useState(false);
  const [relForm, setRelForm] = useState({
    targetBusinessId: '',
    relationshipType: 'Manufacturer-Retailer',
  });
  const [relSaving, setRelSaving] = useState(false);
  const [relError, setRelError] = useState('');

  async function loadWorkspace() {
    if (!activeBusiness?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [bizRes, memRes, relRes] = await Promise.all([
        businessesApi.getById(activeBusiness.id),
        businessesApi.listMembers(activeBusiness.id),
        businessesApi.listRelationships(activeBusiness.id),
      ]);

      const biz = bizRes.data.business;
      setBizForm({
        name: biz.name || '',
        email: biz.email || '',
        phone: biz.phone || '',
        country: biz.country || '',
        registrationDetails: biz.registrationDetails || '',
      });
      setMembers(memRes.data?.members || []);
      setRelationships(relRes.data?.relationships || []);

      if (isAdmin) {
        const invRes = await businessesApi.listInvitations(activeBusiness.id);
        setInvitations(invRes.data?.invitations || []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load business workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkspace();
  }, [activeBusiness?.id, isAdmin]);

  async function handleBusinessUpdate(e) {
    e.preventDefault();
    setBizFeedback(null);
    setBizSaving(true);
    try {
      await businessesApi.update(activeBusiness.id, bizForm);
      await refreshProfile();
      setBizFeedback({ tone: 'success', message: 'Business workspace profile updated.' });
    } catch (err) {
      setBizFeedback({ tone: 'error', message: err.message || 'Unable to update business profile.' });
    } finally {
      setBizSaving(false);
    }
  }

  async function handleInviteSubmit(e) {
    e.preventDefault();
    setInviteError('');
    setLatestInvitePreview('');
    setInviteSaving(true);
    try {
      const res = await businessesApi.createInvitation(activeBusiness.id, inviteForm);
      setLatestInvitePreview(res.data?.invitationTokenPreview || '');
      setInviteForm({ email: '', role: 'Member' });
      await loadWorkspace();
    } catch (err) {
      setInviteError(err.errors?.[0]?.message || err.message || 'Failed to send invitation.');
    } finally {
      setInviteSaving(false);
    }
  }

  async function handleRevokeMembership(membershipId) {
    setMemberFeedback(null);
    try {
      await businessesApi.revokeMembership(membershipId);
      setConfirmRevokeId(null);
      setMemberFeedback({ tone: 'success', message: 'Workspace membership revoked.' });
      await loadWorkspace();
    } catch (err) {
      setConfirmRevokeId(null);
      setMemberFeedback({ tone: 'error', message: err.message || 'Unable to revoke membership.' });
    }
  }

  async function handleCreateRelationship(e) {
    e.preventDefault();
    setRelError('');
    setRelSaving(true);
    try {
      await businessesApi.createRelationship(activeBusiness.id, relForm);
      setRelModalOpen(false);
      setRelForm({ targetBusinessId: '', relationshipType: 'Manufacturer-Retailer' });
      await loadWorkspace();
    } catch (err) {
      setRelError(err.errors?.[0]?.message || err.message || 'Unable to authorize relationship.');
    } finally {
      setRelSaving(false);
    }
  }

  if (!activeBusiness) {
    return (
      <AppShell breadcrumb="Workspace & Team">
        <EmptyState
          icon="domain_disabled"
          title="No active business workspace"
          description="Your account is not currently linked to an active business workspace."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Workspace & Team">
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div>
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
              {activeBusiness.name}
            </h1>
            <Badge tone={getToneForStatus(activeBusiness.status)}>{activeBusiness.status}</Badge>
          </div>
          <p className="font-body text-body-md text-on-surface-muted mt-1">
            {activeBusiness.businessType} Workspace · Role: {currentMembership?.role || 'Member'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap gap-gutter-sm">
            <Button onClick={() => setInviteModalOpen(true)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span>Invite Member</span>
            </Button>
            {isManufacturer && (
              <Button variant="secondary" onClick={() => setRelModalOpen(true)}>
                Authorize Partner
              </Button>
            )}
          </div>
        )}
      </section>

      {loading && <LoadingState label="Loading workspace configuration..." />}
      {error && <ErrorState message={error} onRetry={loadWorkspace} />}

      {!loading && !error && (
        <>
          {/* Business Profile Form */}
          <Card className="flex flex-col gap-gutter-md">
            <CardHeader
              title="Business Profile"
              subtitle="Multi-tenant organization metadata (FR-BIZ-02)."
            />
            <form onSubmit={handleBusinessUpdate} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                <Input
                  id="biz-name"
                  label="Business name"
                  value={bizForm.name}
                  onChange={(e) => setBizForm((p) => ({ ...p, name: e.target.value }))}
                  disabled={!isAdmin}
                  required
                />
                <Input
                  id="biz-email"
                  label="Business email"
                  type="email"
                  value={bizForm.email}
                  onChange={(e) => setBizForm((p) => ({ ...p, email: e.target.value }))}
                  disabled={!isAdmin}
                  required
                />
                <Input
                  id="biz-phone"
                  label="Contact number"
                  value={bizForm.phone}
                  onChange={(e) => setBizForm((p) => ({ ...p, phone: e.target.value }))}
                  disabled={!isAdmin}
                />
                <Input
                  id="biz-country"
                  label="Country"
                  value={bizForm.country}
                  onChange={(e) => setBizForm((p) => ({ ...p, country: e.target.value }))}
                  disabled={!isAdmin}
                />
                <Input
                  id="biz-reg"
                  label="Registration ID"
                  value={bizForm.registrationDetails}
                  onChange={(e) =>
                    setBizForm((p) => ({ ...p, registrationDetails: e.target.value }))
                  }
                  className="font-mono text-mono-sm"
                  disabled={!isAdmin}
                />
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Tenant ID</span>
                  <div className="px-gutter-md py-gutter-sm rounded bg-surface-sidebar border border-outline font-mono text-mono-sm text-on-surface-muted truncate">
                    {activeBusiness.id}
                  </div>
                </div>
              </div>

              {bizFeedback && <Alert tone={bizFeedback.tone}>{bizFeedback.message}</Alert>}

              {isAdmin && (
                <div className="flex justify-end">
                  <Button type="submit" loading={bizSaving}>
                    Save business profile
                  </Button>
                </div>
              )}
            </form>
          </Card>

          {/* Team Members */}
          <section className="flex flex-col gap-gutter-sm">
            <CardHeader
              title="Team Members"
              subtitle="Authorized employees belonging to this workspace (FR-BIZ-03)."
            />
            {memberFeedback && <Alert tone={memberFeedback.tone}>{memberFeedback.message}</Alert>}
            <Table
              rows={members}
              columns={[
                {
                  key: 'user',
                  label: 'Member',
                  render: (m) => (
                    <div>
                      <p className="font-title text-title-sm text-on-surface">
                        {m.user?.fullName || m.userId}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-muted">
                        {m.user?.email}
                      </p>
                    </div>
                  ),
                },
                { key: 'role', label: 'Workspace Role' },
                {
                  key: 'membershipStatus',
                  label: 'Status',
                  render: (m) => (
                    <Badge tone={getToneForStatus(m.membershipStatus)}>{m.membershipStatus}</Badge>
                  ),
                },
                {
                  key: 'actions',
                  label: 'Action',
                  align: 'right',
                  render: (m) =>
                    isAdmin && m.membershipStatus === 'Active' ? (
                      confirmRevokeId === m.id ? (
                        <div className="inline-flex items-center gap-gutter-xs">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleRevokeMembership(m.id)}
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmRevokeId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setConfirmRevokeId(m.id)}
                        >
                          Revoke
                        </Button>
                      )
                    ) : (
                      <span className="text-on-surface-muted text-label-sm">—</span>
                    ),
                },
              ]}
            />
          </section>

          {/* Invitations (Admins only) */}
          {isAdmin && (
            <section className="flex flex-col gap-gutter-sm">
              <CardHeader
                title="Workspace Invitations"
                subtitle="Pending and accepted employee invitations (FR-AUTH-03)."
              />
              <Table
                rows={invitations}
                emptyTitle="No invitations issued"
                emptyDescription="Invite team members to collaborate in this workspace."
                columns={[
                  { key: 'email', label: 'Invitee Email' },
                  { key: 'role', label: 'Assigned Role' },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (inv) => (
                      <Badge tone={getToneForStatus(inv.status)}>{inv.status}</Badge>
                    ),
                  },
                  {
                    key: 'expiresAt',
                    label: 'Expires',
                    align: 'right',
                    render: (inv) => (
                      <span className="tabular-nums text-on-surface-muted">
                        {new Date(inv.expiresAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    ),
                  },
                ]}
              />
            </section>
          )}

          {/* Business Relationships */}
          <section className="flex flex-col gap-gutter-sm">
            <CardHeader
              title="Authorized Partner Relationships"
              subtitle="Manufacturer, Retailer, and Service Center authorization network (FR-BIZ-04)."
            />
            <Table
              rows={relationships}
              emptyTitle="No partner relationships"
              emptyDescription="Authorized relationships between manufacturers, retailers, and service centers appear here."
              columns={[
                {
                  key: 'source',
                  label: 'Source Business',
                  render: (r) => (
                    <span className="font-title text-title-sm text-on-surface">
                      {r.sourceBusiness?.name || r.sourceBusinessId}
                    </span>
                  ),
                },
                {
                  key: 'target',
                  label: 'Partner Business',
                  render: (r) => (
                    <span className="font-title text-title-sm text-on-surface">
                      {r.targetBusiness?.name || r.targetBusinessId}
                    </span>
                  ),
                },
                { key: 'relationshipType', label: 'Type' },
                {
                  key: 'status',
                  label: 'Status',
                  align: 'right',
                  render: (r) => <Badge tone={getToneForStatus(r.status)}>{r.status}</Badge>,
                },
              ]}
            />
          </section>
        </>
      )}

      {/* Invite Member Modal */}
      <Modal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Invite Workspace Member"
        subtitle={`Send a role-scoped invitation to join ${activeBusiness.name}.`}
      >
        <form onSubmit={handleInviteSubmit} className="flex flex-col gap-gutter-md">
          <Input
            id="invite-email"
            label="Employee email"
            type="email"
            value={inviteForm.email}
            onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
            placeholder="colleague@company.com"
            required
          />
          <Select
            id="invite-role"
            label="Assigned role"
            value={inviteForm.role}
            onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
            options={MEMBERSHIP_ROLE_OPTIONS}
          />
          {inviteError && <Alert tone="error">{inviteError}</Alert>}
          {latestInvitePreview && (
            <Alert tone="success" title="Invitation created">
              <p>Development token preview (share with invitee to accept in Profile Settings):</p>
              <p className="font-mono text-mono-sm text-on-surface break-all mt-1">
                {latestInvitePreview}
              </p>
            </Alert>
          )}
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button variant="secondary" onClick={() => setInviteModalOpen(false)}>
              Close
            </Button>
            <Button type="submit" loading={inviteSaving}>
              Send invitation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Authorize Partner Modal */}
      <Modal
        open={relModalOpen}
        onClose={() => setRelModalOpen(false)}
        title="Authorize Partner Business"
        subtitle="Link an authorized Retailer or Service Center to your manufacturer workspace."
      >
        <form onSubmit={handleCreateRelationship} className="flex flex-col gap-gutter-md">
          <Input
            id="rel-target-id"
            label="Target business ID"
            value={relForm.targetBusinessId}
            onChange={(e) => setRelForm((p) => ({ ...p, targetBusinessId: e.target.value }))}
            placeholder="e.g. biz_metrotech_02"
            className="font-mono text-mono-sm"
            required
          />
          <Select
            id="rel-type"
            label="Relationship type"
            value={relForm.relationshipType}
            onChange={(e) => setRelForm((p) => ({ ...p, relationshipType: e.target.value }))}
            options={[
              { value: 'Manufacturer-Retailer', label: 'Manufacturer-Retailer' },
              { value: 'Manufacturer-ServiceCenter', label: 'Manufacturer-ServiceCenter' },
            ]}
          />
          {relError && <Alert tone="error">{relError}</Alert>}
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button variant="secondary" onClick={() => setRelModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={relSaving}>
              Authorize partner
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
