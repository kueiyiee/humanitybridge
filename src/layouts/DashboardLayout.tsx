import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { m, useReducedMotion } from 'motion/react';
import {
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Ellipsis,
  LogOut,
  Menu,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';
import { OverflowPopover } from '../components/OverflowPopover';
import { WorkspaceCommandMenu } from '../components/WorkspaceCommandMenu';
import { motionTokens, PageTransition } from '../components/motion/MotionPrimitives';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  group?: string;
  permission?: string;
  permissions?: string[];
}

export function canAccessDashboardItem(item: DashboardNavItem, permissions: string[]): boolean {
  if (!item.permission && !item.permissions?.length) return true;
  return Boolean(item.permission && permissions.includes(item.permission)) ||
    Boolean(item.permissions?.some((permission) => permissions.includes(permission)));
}

interface DashboardLayoutProps {
  title: string;
  roleLabel: string;
  navItems: DashboardNavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onNotificationsClick?: () => void;
  notificationsActive?: boolean;
  notificationCount?: number;
  footerStatus?: React.ReactNode;
  variant?: 'admin' | 'default';
  children: React.ReactNode;
}

const COLLAPSED_STORAGE_KEY = 'hb_admin_sidebar_collapsed';

function getInitialSidebarState() {
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function DashboardLayout({
  title,
  roleLabel,
  navItems,
  activeTab,
  onSelectTab,
  onNotificationsClick,
  notificationsActive = false,
  notificationCount = 0,
  footerStatus,
  variant = 'default',
  children,
}: DashboardLayoutProps) {
  const { user, permissions, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const [mobileNavigationOpen, setMobileNavigationOpen] = React.useState(false);
  const mobileCloseButtonRef = React.useRef<HTMLButtonElement>(null);
  const mobileNavTriggerRef = React.useRef<HTMLButtonElement>(null);
  const mobileSidebarRef = React.useRef<HTMLElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(getInitialSidebarState);
  const visibleNavItems = navItems.filter((item) => canAccessDashboardItem(item, permissions));
  const overviewItems = visibleNavItems.filter((item) => item.group === 'Overview');
  const groupedItems = new Map<string, DashboardNavItem[]>();

  for (const item of visibleNavItems) {
    if (item.group === 'Overview') continue;
    const group = item.group || 'Workspace';
    groupedItems.set(group, [...(groupedItems.get(group) || []), item]);
  }

  const notificationsItem = visibleNavItems.find((item) => item.id === 'notifications');
  const canOpenNotifications = Boolean(notificationsItem || onNotificationsClick);
  const initials = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();
  const adminVariant = variant === 'admin';
  const isSidebarCollapsed = adminVariant && sidebarCollapsed;

  React.useEffect(() => {
    if (!adminVariant) return;
    try {
      window.localStorage.setItem(COLLAPSED_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // The sidebar remains usable for the current session.
    }
  }, [adminVariant, sidebarCollapsed]);

  React.useEffect(() => {
    if (!mobileNavigationOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    mobileCloseButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavigationOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        mobileSidebarRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      );
      if (focusable.length === 0) {
        event.preventDefault();
        mobileCloseButtonRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focusInsideSidebar = mobileSidebarRef.current?.contains(document.activeElement);
      if (event.shiftKey && (!focusInsideSidebar || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!focusInsideSidebar || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      mobileNavTriggerRef.current?.focus();
    };
  }, [mobileNavigationOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const selectTab = (id: string) => {
    onSelectTab(id);
    setMobileNavigationOpen(false);
  };

  const renderNavigationItem = (item: DashboardNavItem) => {
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-label={isSidebarCollapsed && !mobileNavigationOpen ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        title={isSidebarCollapsed && !mobileNavigationOpen ? item.label : undefined}
        onClick={() => selectTab(item.id)}
        className={`hb-sidebar-nav-item ${active ? 'is-active' : ''} ${isSidebarCollapsed && !mobileNavigationOpen ? 'is-collapsed' : ''}`}
      >
        <span className="hb-sidebar-nav-icon" aria-hidden="true">{item.icon}</span>
        <span className="hb-sidebar-nav-label">{item.label}</span>
        {item.id === (adminVariant ? 'people-centre' : 'notifications') && notificationCount > 0 && (
          <span className="hb-sidebar-nav-count">{notificationCount > 99 ? '99+' : notificationCount}</span>
        )}
        {active && (
          <m.span
            className="hb-sidebar-active-marker"
            initial={{ opacity: 0, scale: 0.65 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : motionTokens.duration.quick, ease: motionTokens.ease }}
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  const renderSidebarNavigation = () => (
    <nav aria-label={`${title} navigation`} className="hb-sidebar-navigation">
      {adminVariant && (
        <div className="hb-sidebar-primary-navigation">
          {visibleNavItems.map(renderNavigationItem)}
        </div>
      )}
      {!adminVariant && (
        <>
          {overviewItems.length > 0 && (
            <section className="hb-sidebar-section" aria-label="Executive">
              {overviewItems.map(renderNavigationItem)}
            </section>
          )}
          {Array.from(groupedItems.entries()).map(([group, items]) => (
            <section className="hb-sidebar-section" key={group} aria-label={group}>
              <p className="hb-sidebar-section-label">{group}</p>
              {items.map(renderNavigationItem)}
            </section>
          ))}
        </>
      )}
    </nav>
  );

  return (
    <div className={`hb-dashboard-shell hb-admin-console relative isolate min-h-screen overflow-x-clip text-[var(--hb-text)] ${adminVariant ? 'is-admin-console' : ''} ${isSidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}>
      <a className="hb-skip-link" href="#workspace-main">Skip to workspace content</a>
      {mobileNavigationOpen && (
        <button
          type="button"
          className="hb-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavigationOpen(false)}
        />
      )}

      <aside ref={mobileSidebarRef} className={`hb-console-sidebar ${mobileNavigationOpen ? 'is-mobile-open' : ''}`} aria-label={`${title} sidebar`} role={mobileNavigationOpen ? 'dialog' : undefined} aria-modal={mobileNavigationOpen ? true : undefined}>
        <div className="hb-sidebar-brand">
          <Link to="/" aria-label="HumanityBridge SS home" className="hb-sidebar-logo">
            <BrandLogo className="h-[55px] w-[165px]" />
          </Link>
          {!adminVariant && <div className="hb-sidebar-identity">
            <p>{title}</p>
            <span>{roleLabel}</span>
          </div>}
          <button
            type="button"
            className="hb-mobile-sidebar-close"
            ref={mobileCloseButtonRef}
            aria-label="Close navigation"
            onClick={() => setMobileNavigationOpen(false)}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="hb-sidebar-scroll">
          {renderSidebarNavigation()}
        </div>

        <div className="hb-sidebar-footer">
          {footerStatus}
          {adminVariant && (
            <button
              type="button"
              className="hb-sidebar-collapse"
              onClick={() => setSidebarCollapsed((current) => !current)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isSidebarCollapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
              {!isSidebarCollapsed && <span>Collapse menu</span>}
            </button>
          )}
          <div className="hb-sidebar-footer-actions">
            <button type="button" onClick={() => void handleLogout()} aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {!isSidebarCollapsed && <span>Sign out</span>}
            </button>
          </div>
        </div>
      </aside>

      <div className="hb-console-main">
        <header className="hb-topbar hb-console-topbar">
          <div className="hb-topbar-inner">
            <button
              type="button"
              className="hb-mobile-nav-trigger"
              ref={mobileNavTriggerRef}
              aria-label="Open navigation"
              aria-expanded={mobileNavigationOpen}
              onClick={() => setMobileNavigationOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="hb-topbar-breadcrumb">
              <span>{title}</span>
              <ChevronDown className="h-3 w-3 -rotate-90" aria-hidden="true" />
              <strong>{visibleNavItems.find((item) => item.id === activeTab)?.label || title}</strong>
            </div>

            <WorkspaceCommandMenu items={visibleNavItems} onSelect={selectTab} />

            <div className="hb-topbar-actions">
              {canOpenNotifications && (
                <button
                  type="button"
                  onClick={() => {
                    if (onNotificationsClick) onNotificationsClick();
                    else if (notificationsItem) selectTab(notificationsItem.id);
                  }}
                  aria-label={notificationCount > 0 ? `${notificationCount} unread notifications and alerts` : 'Notifications & Alerts'}
                  aria-current={notificationsActive || (notificationsItem && activeTab === notificationsItem.id) ? 'page' : undefined}
                  className="hb-topbar-icon-button"
                >
                  <Bell className="h-[17px] w-[17px]" aria-hidden="true" />
                  {notificationCount > 0 && <span className="hb-notification-pulse">{notificationCount > 99 ? '99+' : notificationCount}</span>}
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="hb-topbar-icon-button"
              >
                {theme === 'dark' ? <Sun className="h-[17px] w-[17px]" aria-hidden="true" /> : <Moon className="h-[17px] w-[17px]" aria-hidden="true" />}
              </button>

              <div className="hb-account-menu">
                <OverflowPopover
                  label="Account menu"
                  trigger={(
                    <>
                      <span className="hb-account-avatar" aria-hidden="true">{initials}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--hb-muted)]" aria-hidden="true" />
                    </>
                  )}
                  triggerClassName="hb-account-trigger"
                >
                  <div className="space-y-3">
                    <div className="px-3 py-2">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-[.14em] text-[var(--hb-muted)]">Administrator Account</p>
                      <p className="truncate text-sm font-semibold text-[var(--hb-text-strong)]">{user?.displayName || user?.email || 'Account holder'}</p>
                      {user?.displayName && <p className="truncate text-xs text-[var(--hb-muted)]">{user.email}</p>}
                      <p className="mt-2 text-xs font-semibold text-[var(--hb-text-strong)]">{roleLabel}</p>
                      <p className="mt-2 text-[11px] text-[var(--hb-muted)]">Workspace status: Secure Workspace</p>
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--hb-muted)]">
                        {user?.mfaEnabled
                          ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          : <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                        Multi-factor Authentication: {user?.mfaEnabled ? 'Enabled' : 'Not Enabled'}
                      </p>
                      {!user?.mfaEnabled && (
                        <p className="mt-2 rounded-md border border-amber-300/50 bg-amber-50 px-2.5 py-2 text-[11px] leading-4 text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
                          Security advisory: enable multi-factor authentication to strengthen this account.
                        </p>
                      )}
                    </div>
                  </div>
                </OverflowPopover>
              </div>

            </div>
          </div>
        </header>

        <main id="workspace-main" tabIndex={-1} className="hb-console-content relative z-10 mx-auto w-full max-w-[1640px] p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-10 xl:p-10">
          <PageTransition key={activeTab}>{children}</PageTransition>
        </main>
      </div>

      <nav className="hb-mobile-dock lg:hidden" aria-label={`${title} quick navigation`}>
        {visibleNavItems.slice(0, 4).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTab(item.id)}
            aria-current={activeTab === item.id ? 'page' : undefined}
            className={activeTab === item.id ? 'is-active' : ''}
          >
            <span aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
        <button type="button" onClick={() => setMobileNavigationOpen(true)} aria-label="Open all workspace sections">
          <span aria-hidden="true"><Ellipsis className="h-4 w-4" /></span>
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
