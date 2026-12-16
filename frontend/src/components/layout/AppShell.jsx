import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { getDashboardPathForRole, useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, ROLE_NAVIGATION } from '../../config/navigation';
import { notificationsApi } from '../../api/notifications.api';

function getInitials(name) {
  const parts = String(name || 'CB').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function AppShell({ breadcrumb = 'Dashboard', searchQuery = '', onSearchChange, children }) {
  const { user, memberships, activeBusiness, logout, switchBusiness } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [notifsLoading, setNotifsLoading] = useState(false);
  const [notifsError, setNotifsError] = useState('');

  const profileMenuRef = useRef(null);
  const notifRef = useRef(null);
  const workspaceRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
    setNotifOpen(false);
    setWorkspaceOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    notificationsApi
      .getUnreadCount()
      .then((res) => {
        if (!cancelled) setUnreadCount(res.data?.unreadCount ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, location.pathname]);

  async function toggleNotifMenu() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user?.id) {
      setNotifsLoading(true);
      setNotifsError('');
      try {
        const res = await notificationsApi.list({ limit: 5 });
        setRecentNotifs(res.data?.notifications || []);
        setUnreadCount(res.data?.unreadCount ?? 0);
      } catch (err) {
        setNotifsError(err.message || 'Unable to load notifications');
      } finally {
        setNotifsLoading(false);
      }
    }
  }

  async function handleNotificationClick(notif) {
    if (!notif.readAt) {
      try {
        await notificationsApi.markRead(notif.id);
        setUnreadCount((c) => Math.max(0, c - 1));
        setRecentNotifs((list) =>
          list.map((n) => (n.id === notif.id ? { ...n, readAt: new Date().toISOString() } : n))
        );
      } catch {
        // non-blocking
      }
    }
    setNotifOpen(false);
    if (notif.relatedEntityType === 'Claim' && notif.relatedEntityId) {
      if (user?.role === 'customer') {
        navigate(`/customer/claims/${notif.relatedEntityId}`);
        return;
      }
      if (user?.role === 'manufacturer') {
        navigate(`/manufacturer/claims/${notif.relatedEntityId}`);
        return;
      }
      if (user?.role === 'retailer') {
        navigate(`/retailer/claims/${notif.relatedEntityId}`);
        return;
      }
    }
    if (notif.relatedEntityType === 'ServiceRequest' && notif.relatedEntityId && user?.role === 'service_center') {
      navigate(`/service-center/requests/${notif.relatedEntityId}`);
      return;
    }
    navigate(user?.role === 'customer' ? '/customer/notifications' : '/notifications');
  }

  async function handleMarkAllRead() {
    try {
      await notificationsApi.markAllRead();
      setUnreadCount(0);
      setRecentNotifs((list) => list.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    function handleOutsideClick(e) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (workspaceRef.current && !workspaceRef.current.contains(e.target)) {
        setWorkspaceOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const navItems = ROLE_NAVIGATION[user?.role] || ROLE_NAVIGATION.customer;
  const roleTitle = ROLE_LABELS[user?.role] || 'Portal';
  const initials = getInitials(user?.fullName);

  const workspaceLabel =
    user?.role === 'customer'
      ? 'Workspace'
      : user?.role === 'super_admin'
        ? 'Platform Scope'
        : 'Business';

  const workspaceName =
    user?.role === 'customer'
      ? 'Personal Vault'
      : user?.role === 'super_admin'
        ? 'Global Governance'
        : activeBusiness?.name || 'Unassigned Workspace';

  const breadcrumbRoot =
    user?.role === 'customer'
      ? 'Home'
      : user?.role === 'super_admin'
        ? 'Platform'
        : activeBusiness?.name || 'Workspace';

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const sidebarContent = (isMobile = false) => {
    const showLabels = isMobile || !collapsed;

    return (
      <div className="flex flex-col justify-between h-full">
        <div className="flex flex-col">
          {/* Brand Header */}
          <div className="h-16 px-gutter-md border-b border-outline flex items-center justify-between">
            <Link
              to={getDashboardPathForRole(user?.role)}
              className="flex items-center gap-gutter-sm min-w-0"
            >
              <div className="w-8 h-8 rounded bg-primary-container border border-outline flex items-center justify-center text-secondary shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified_user
                </span>
              </div>
              {showLabels && (
                <div className="truncate">
                  <span className="font-headline text-title-lg text-on-surface-sidebar block leading-tight">
                    ClaimBack
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted block">
                    {user?.role === 'customer' ? 'Customer Portal' : roleTitle}
                  </span>
                </div>
              )}
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="w-7 h-7 rounded flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="w-7 h-7 rounded flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors duration-state-change cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  dock_to_left
                </span>
              </button>
            )}
          </div>

          {/* Workspace Badge / Switcher */}
          {showLabels && (
            <div ref={workspaceRef} className="px-gutter-md py-gutter-md border-b border-outline-subtle relative">
              <button
                type="button"
                onClick={() => memberships.length > 1 && setWorkspaceOpen((v) => !v)}
                className={`w-full text-left px-gutter-sm py-gutter-xs rounded bg-surface-card border border-outline flex items-center justify-between gap-gutter-xs ${
                  memberships.length > 1 ? 'hover:border-secondary cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-on-surface-muted">{workspaceLabel}</p>
                  <p className="font-title text-title-sm text-on-surface truncate">{workspaceName}</p>
                </div>
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-muted shrink-0"
                  aria-hidden="true"
                >
                  unfold_more
                </span>
              </button>

              {workspaceOpen && memberships.length > 1 && (
                <div className="mt-gutter-xs bg-surface-elevated border border-outline rounded p-gutter-xs popover-shadow z-30">
                  {memberships.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        switchBusiness(m.businessId);
                        setWorkspaceOpen(false);
                      }}
                      className={`w-full text-left px-gutter-sm py-1.5 rounded text-body-sm flex items-center justify-between ${
                        activeBusiness?.id === m.businessId
                          ? 'bg-primary-container text-secondary'
                          : 'text-on-surface hover:bg-surface-card'
                      }`}
                    >
                      <span className="truncate">{m.business?.name}</span>
                      <span className="font-label text-label-sm text-on-surface-muted">{m.role}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Navigation Links */}
          <nav aria-label={`${roleTitle} navigation`} className="p-gutter-sm flex flex-col gap-gutter-xs">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed && !isMobile ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-gutter-sm px-gutter-sm py-2 rounded transition-colors duration-state-change ${
                    isActive
                      ? 'bg-primary-container text-secondary border-l-2 border-secondary'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/60'
                  }`
                }
              >
                <span className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  {showLabels && (
                    <span className="font-label text-label-lg truncate">{item.label}</span>
                  )}
                </span>
                {showLabels && item.badge && (
                  <span
                    className={`font-label text-label-sm px-1.5 py-0.5 rounded-full tabular-nums ${
                      item.badgeTone === 'primary'
                        ? 'bg-primary text-on-primary'
                        : item.badgeTone === 'warning'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-surface-elevated text-secondary'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Settings & Profile */}
        <div className="p-gutter-sm border-t border-outline-subtle flex flex-col gap-gutter-xs">
          <NavLink
            to="/settings/profile"
            title={collapsed && !isMobile ? 'Settings' : undefined}
            className={({ isActive }) =>
              `flex items-center gap-gutter-sm px-gutter-sm py-2 rounded transition-colors duration-state-change ${
                isActive
                  ? 'bg-primary-container text-secondary border-l-2 border-secondary'
                  : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/60'
              }`
            }
          >
            <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
              settings
            </span>
            {showLabels && <span className="font-label text-label-lg">Settings</span>}
          </NavLink>

          <Link
            to="/settings/profile"
            className="flex items-center gap-gutter-sm px-gutter-sm py-2 rounded bg-surface-card border border-outline hover:border-secondary transition-colors duration-state-change"
          >
            <div className="w-8 h-8 rounded-full bg-primary-container border border-outline flex items-center justify-center text-secondary shrink-0">
              <span className="font-label text-label-md">{initials}</span>
            </div>
            {showLabels && (
              <div className="min-w-0">
                <p className="font-title text-title-sm text-on-surface truncate">
                  {user?.fullName}
                </p>
                <p className="font-body text-body-sm text-on-surface-muted truncate">
                  {user?.email}
                </p>
              </div>
            )}
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-surface-sidebar border-r border-outline min-h-screen transition-all duration-surface-enter ${
          collapsed ? 'w-[68px]' : 'w-[250px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0B0E0C]/80"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-[260px] max-w-[85vw] bg-surface-sidebar border-r border-outline h-full">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface">
        {/* Top Bar (64px) */}
        <header className="h-16 bg-surface-sidebar/60 border-b border-outline px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded bg-surface-card border border-outline flex items-center justify-center text-on-surface hover:border-secondary cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm min-w-0">
              <span className="font-body text-body-sm text-on-surface-muted truncate hidden sm:inline">
                {breadcrumbRoot}
              </span>
              <span
                className="material-symbols-outlined text-[16px] text-on-surface-muted hidden sm:inline"
                aria-hidden="true"
              >
                chevron_right
              </span>
              <span className="font-label text-label-md text-on-surface truncate">
                {breadcrumb}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {/* Search Input */}
            <div className="hidden md:flex items-center relative w-64">
              <span
                className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                disabled={!onSearchChange}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={onSearchChange ? 'Search workspace...' : 'Search available on list pages'}
                aria-label="Global search"
                className="w-full pl-9 pr-gutter-sm py-1.5 rounded bg-surface border border-outline text-on-surface placeholder-on-surface-muted/60 font-body text-body-sm focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={toggleNotifMenu}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface-card text-on-surface border border-outline hover:border-secondary transition-colors duration-state-change cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  notifications
                </span>
                {unreadCount > 0 && (
                  <span
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent"
                    aria-label={`${unreadCount} unread notifications`}
                  />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-elevated border border-outline rounded-md p-gutter-md popover-shadow z-40">
                  <div className="flex items-center justify-between pb-gutter-sm border-b border-outline gap-gutter-xs">
                    <span className="font-title text-title-sm text-on-surface">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="font-label text-label-sm text-secondary hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="py-gutter-xs max-h-72 overflow-y-auto divide-y divide-outline-subtle">
                    {notifsLoading && (
                      <p className="font-body text-body-sm text-on-surface-muted py-gutter-md text-center">
                        Loading notifications...
                      </p>
                    )}
                    {!notifsLoading && recentNotifs.length === 0 && (
                      <p className="font-body text-body-sm text-on-surface-muted py-gutter-md text-center">
                        You are all caught up.
                      </p>
                    )}
                    {!notifsLoading &&
                      recentNotifs.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className="w-full text-left py-gutter-sm px-1 hover:bg-surface-card rounded transition-colors cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-label text-label-md text-on-surface">
                              {n.title}
                            </span>
                            {!n.readAt && (
                              <span className="w-2 h-2 rounded-full bg-accent shrink-0 mt-1.5" />
                            )}
                          </div>
                          <p className="font-body text-body-sm text-on-surface-muted line-clamp-2 mt-0.5">
                            {n.message}
                          </p>
                        </button>
                      ))}
                  </div>

                  <div className="pt-gutter-sm border-t border-outline mt-gutter-xs">
                    <Link
                      to={user?.role === 'customer' ? '/customer/notifications' : '/notifications'}
                      onClick={() => setNotifOpen(false)}
                      className="block text-center font-label text-label-md text-secondary hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="Open profile menu"
                className="inline-flex items-center gap-gutter-xs pl-1.5 pr-2 py-1 rounded-full bg-surface-card border border-outline hover:border-secondary transition-colors duration-state-change cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-primary-container flex items-center justify-center font-label text-label-sm text-secondary">
                  {initials}
                </span>
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-muted"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-surface-elevated border border-outline rounded-md p-gutter-xs popover-shadow z-40">
                  <div className="px-gutter-sm py-gutter-sm border-b border-outline">
                    <p className="font-title text-title-sm text-on-surface truncate">
                      {user?.fullName}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-muted truncate">
                      {user?.email}
                    </p>
                    <p className="font-label text-label-sm text-secondary mt-0.5">{roleTitle}</p>
                  </div>
                  <div className="py-1 flex flex-col">
                    <Link
                      to="/settings/profile"
                      className="flex items-center gap-gutter-sm px-gutter-sm py-2 rounded text-body-sm text-on-surface hover:bg-surface-card"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        person
                      </span>
                      <span>Profile &amp; Account Settings</span>
                    </Link>
                    {['manufacturer', 'retailer', 'service_center'].includes(user?.role) && (
                      <Link
                        to="/workspace"
                        className="flex items-center gap-gutter-sm px-gutter-sm py-2 rounded text-body-sm text-on-surface hover:bg-surface-card"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          groups
                        </span>
                        <span>Workspace &amp; Team</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-gutter-sm px-gutter-sm py-2 rounded text-body-sm text-error hover:bg-error-container/60 text-left cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        logout
                      </span>
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="p-gutter-md lg:p-gutter-xl max-w-[1400px] w-full mx-auto flex flex-col gap-gutter-lg flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
