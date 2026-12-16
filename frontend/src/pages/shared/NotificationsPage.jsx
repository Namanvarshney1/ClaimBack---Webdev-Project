import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { notificationsApi } from '../../api/notifications.api';
import { useAuth } from '../../context/AuthContext';

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [prefs, setPrefs] = useState({ inAppEnabled: true, emailEnabled: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [prefBanner, setPrefBanner] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, prefRes] = await Promise.all([
        notificationsApi.list({ unreadOnly: unreadOnly ? 'true' : '', page, limit: 20 }),
        notificationsApi.getPreferences(),
      ]);
      setNotifications(listRes.data?.notifications || []);
      setPagination(listRes.data?.pagination || { total: 0, page: 1, totalPages: 1 });
      setUnreadCount(listRes.data?.unreadCount ?? 0);
      if (prefRes.data?.preferences) {
        setPrefs(prefRes.data.preferences);
      }
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleMarkRead(notifId) {
    setActionError('');
    try {
      await notificationsApi.markRead(notifId);
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Unable to mark notification as read.');
    }
  }

  async function handleMarkAllRead() {
    setActionError('');
    try {
      await notificationsApi.markAllRead();
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Unable to mark all notifications as read.');
    }
  }

  async function handleTogglePreference(key) {
    const nextPrefs = { ...prefs, [key]: !prefs[key] };
    setPrefs(nextPrefs);
    setPrefBanner('');
    setActionError('');
    try {
      const res = await notificationsApi.updatePreferences(nextPrefs);
      if (res.data?.preferences) setPrefs(res.data.preferences);
      setPrefBanner('Notification preferences updated.');
    } catch (err) {
      setPrefs(prefs);
      setActionError(err.message || 'Unable to update notification preferences.');
    }
  }

  function handleOpenRelated(notif) {
    if (notif.relatedEntityType === 'Claim' && notif.relatedEntityId) {
      if (user?.role === 'customer') navigate(`/customer/claims/${notif.relatedEntityId}`);
      else if (user?.role === 'manufacturer') navigate(`/manufacturer/claims/${notif.relatedEntityId}`);
      else if (user?.role === 'retailer') navigate(`/retailer/claims/${notif.relatedEntityId}`);
      else if (user?.role === 'super_admin') navigate(`/admin/claims/${notif.relatedEntityId}`);
    } else if (notif.relatedEntityType === 'ServiceRequest' && notif.relatedEntityId) {
      if (user?.role === 'service_center') {
        navigate(`/service-center/requests/${notif.relatedEntityId}`);
      }
    }
  }

  return (
    <AppShell breadcrumb="Notifications">
      <div className="space-y-gutter-lg max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">Notifications</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-1">
              In-app claim, review, and service dispatch alerts for your account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <Button
              variant={unreadOnly ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setUnreadOnly((v) => !v)}
            >
              {unreadOnly ? 'Show All' : `Unread Only (${unreadCount})`}
            </Button>
            {unreadCount > 0 && (
              <Button variant="primary" size="sm" onClick={handleMarkAllRead}>
                Mark All Read
              </Button>
            )}
          </div>
        </div>

        <Card title="Delivery Channels" subtitle="Configure how claim and service notifications reach you.">
          {prefBanner && <Alert tone="success" className="mb-gutter-sm">{prefBanner}</Alert>}
          <div className="flex flex-wrap gap-gutter-lg">
            <label className="flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(prefs.inAppEnabled)}
                onChange={() => handleTogglePreference('inAppEnabled')}
                className="accent-primary w-4 h-4"
              />
              <span className="font-body text-body-md text-on-surface">In-app notifications</span>
            </label>
            <label className="flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(prefs.emailEnabled)}
                onChange={() => handleTogglePreference('emailEnabled')}
                className="accent-primary w-4 h-4"
              />
              <span className="font-body text-body-md text-on-surface">
                Email notifications (logged via provider abstraction when configured)
              </span>
            </label>
          </div>
        </Card>

        {actionError && <Alert tone="error">{actionError}</Alert>}
        {loading && <LoadingState label="Loading notifications..." />}
        {!loading && error && <ErrorState message={error} onRetry={loadData} />}

        {!loading && !error && notifications.length === 0 && (
          <Card>
            <EmptyState
              icon="notifications_none"
              title="No notifications"
              description={unreadOnly ? 'You have no unread notifications.' : 'Events on claims and service assignments will appear here.'}
            />
          </Card>
        )}

        {!loading && !error && notifications.length > 0 && (
          <Card title="Activity Feed">
            <div className="divide-y divide-outline-subtle">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <span className="font-title text-title-sm text-on-surface">{n.title}</span>
                      {!n.readAt ? (
                        <Badge tone="warning">Unread</Badge>
                      ) : (
                        <Badge tone="neutral">Read</Badge>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-muted">{n.message}</p>
                    <p className="font-mono text-label-sm text-on-surface-muted">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                    {n.relatedEntityId && (
                      <Button variant="outline" size="sm" onClick={() => handleOpenRelated(n)}>
                        Open Case
                      </Button>
                    )}
                    {!n.readAt && (
                      <Button variant="secondary" size="sm" onClick={() => handleMarkRead(n.id)}>
                        Mark Read
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-on-surface-muted">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} notifications)
            </span>
            <div className="flex gap-gutter-xs">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
