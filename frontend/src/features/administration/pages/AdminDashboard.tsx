import React, { Suspense, lazy, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { canAccessDashboardItem, DashboardLayout, type DashboardNavItem } from '../../../layouts/DashboardLayout';
import { useAuth } from '../../../contexts/AuthContext';
import { apiRequest } from '../../../services/api';
import { ROLE_DISPLAY_NAMES } from '../../../../../packages/shared/types/index';
import { AdminDashboardOverview } from './AdminDashboardOverview';
import type { AdminDashboardData } from './AdminDashboardTypes';
const AdminBankTransfersPanel = lazy(() =>
  import('../../finance/pages/AdminBankTransfersPanel').then((module) => ({ default: module.AdminBankTransfersPanel })),
);
const AdminCommentModerationPanel = lazy(() =>
  import('../../community/pages/AdminCommunityEngagement').then((module) => ({ default: module.AdminCommentModerationPanel })),
);
const AdminContributionReviewPanel = lazy(() =>
  import('../../community/pages/AdminCommunityEngagement').then((module) => ({ default: module.AdminContributionReviewPanel })),
);
const AdminDocumentCentre = lazy(() =>
  import('../../governance/pages/AdminDocumentCentre').then((module) => ({ default: module.AdminDocumentCentre })),
);
const AdminNotificationsPanel = lazy(() =>
  import('../../community/pages/AdminNotificationsPanel').then((module) => ({ default: module.AdminNotificationsPanel })),
);
const AdminCommunicationCentre = lazy(() =>
  import('../../community/pages/AdminCommunicationCentre').then((module) => ({ default: module.AdminCommunicationCentre })),
);
import { formatOrganizationTimestamp } from '../../../app/utils/dateTime';
const MfaSettingsPanel = lazy(() =>
  import('../../../components/security/MfaSettingsPanel').then((module) => ({ default: module.MfaSettingsPanel })),
);
const AdminOutreachAndNewsPanel = lazy(() =>
  import('./AdminOperationsPanels').then((module) => ({ default: module.AdminOutreachAndNewsPanel })),
);
import {
  PUBLISHING_CATEGORIES,
  PUBLISHING_LEGACY_TABS,
  UnifiedPublishingCentre,
  type PublishingCategoryId,
} from '../../publishing/pages/UnifiedPublishingCentre';
import {
  ADMIN_CENTRE_MODULES,
  ADMIN_NAV,
  centreForModule,
  isAdminCentreId,
  type AdminCentreId,
} from './adminNavigation';
const AdminContributionVerificationPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminContributionVerificationPanel })),
);
const AdminFinancialReportsPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminFinancialReportsPanel })),
);
const AdminFinancialsPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminFinancialsPanel })),
);
const AdminAuditPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminAuditPanel })),
);
const AdminSafeguardingAndSettingsPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminSafeguardingAndSettingsPanel })),
);
const AdminUsersPanel = lazy(() =>
  import('../../governance/pages/AdminGovernancePanels').then((module) => ({ default: module.AdminUsersPanel })),
);

function AdminCentreNavigation({
  centreId,
  activeModuleId,
  onSelect,
  permissions,
}: {
  centreId: AdminCentreId;
  activeModuleId: string;
  onSelect: (moduleId: string) => void;
  permissions: string[];
}) {
  const centreLabel = ADMIN_NAV.find((item) => item.id === centreId)?.label || 'Administration';
  const modules = ADMIN_CENTRE_MODULES[centreId].filter((item) =>
    canAccessDashboardItem(item, permissions),
  );

  return (
    <nav
      aria-label={`${centreLabel} workspaces`}
      className="mb-5 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0D223D]"
    >
      {modules.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={activeModuleId === item.id ? 'page' : undefined}
          onClick={() => onSelect(item.id)}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 ${
            activeModuleId === item.id
              ? 'bg-[#0B1F3A] text-white dark:bg-[#00BCEB] dark:text-[#071324]'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10'
          }`}
        >
          <span aria-hidden="true">{item.icon}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function formatHealthTimestamp(value: string): string {
  return formatOrganizationTimestamp(value);
}

export function AdminDashboard() {
  const { user, permissions } = useAuth();
  const [dashboardRange, setDashboardRange] = useState(() => {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - 5);
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  });
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedCentreModules, setSelectedCentreModules] = useState<Record<AdminCentreId, string>>({
    'community-centre': 'community-comments',
    'finance-centre': 'financials',
    'people-centre': 'users',
    'governance-centre': 'safeguarding',
    'system-administration': 'settings',
  });
  const [publishingRequest, setPublishingRequest] = useState<{ category: PublishingCategoryId; revision: number } | null>(null);
  const selectCentreModule = (centreId: AdminCentreId, moduleId: string) => {
    const item = ADMIN_CENTRE_MODULES[centreId].find((candidate) => candidate.id === moduleId);
    if (!item || !canAccessDashboardItem(item, permissions)) return;
    setSelectedCentreModules((current) => ({ ...current, [centreId]: moduleId }));
    setActiveTab(centreId);
  };
  const navigateToTab = (tab: string) => {
    const legacyCategory = PUBLISHING_LEGACY_TABS[tab];
    if (legacyCategory) {
      const category = PUBLISHING_CATEGORIES.find((candidate) => candidate.id === legacyCategory);
      if (category?.permissions.some((permission) => permissions.includes(permission))) {
        setPublishingRequest((current) => ({ category: legacyCategory, revision: (current?.revision || 0) + 1 }));
        setActiveTab('publishing-centre');
      }
      return;
    }
    const centreId = centreForModule(tab);
    if (centreId) {
      selectCentreModule(centreId, tab);
      return;
    }
    const item = ADMIN_NAV.find((candidate) => candidate.id === tab);
    if (!item || !canAccessDashboardItem(item, permissions)) return;
    if (isAdminCentreId(tab)) {
      const selectedModule = selectedCentreModules[tab];
      const selectedItem = ADMIN_CENTRE_MODULES[tab].find((candidate) => candidate.id === selectedModule);
      if (!selectedItem || !canAccessDashboardItem(selectedItem, permissions)) {
        const firstAvailable = ADMIN_CENTRE_MODULES[tab].find((candidate) =>
          canAccessDashboardItem(candidate, permissions),
        );
        if (firstAvailable) {
          setSelectedCentreModules((current) => ({ ...current, [tab]: firstAvailable.id }));
        }
      }
    }
    setActiveTab(tab);
  };

  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['admin-dashboard', dashboardRange.from, dashboardRange.to],
    queryFn: () => apiRequest<AdminDashboardData>(`/admin/dashboard?from=${dashboardRange.from}&to=${dashboardRange.to}`),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const { data: notificationsData } = useQuery({
    queryKey: ['admin-notifications'],
    queryFn: () => apiRequest<Array<{ id: number; isRead: boolean }>>('/admin/notifications'),
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  const { data: liveness, isPending: livenessPending, isError: livenessError } = useQuery({
    queryKey: ['platform-health-liveness'],
    queryFn: async () => {
      const response = await fetch('/api/health/live', { cache: 'no-store' });
      const payload = await response.json() as { success?: boolean; data?: { status?: string } };
      if (!response.ok || payload.success !== true || payload.data?.status !== 'alive') {
        throw new Error('The platform liveness check did not confirm availability.');
      }
      return payload.data.status;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  });
  const { data: readiness, isError: readinessError } = useQuery({
    queryKey: ['platform-health-readiness'],
    queryFn: async () => {
      const response = await fetch('/api/health/ready', { cache: 'no-store' });
      const payload = await response.json() as {
        data?: { status?: string; database?: { dialect?: string; status?: string } };
      };
      if (!payload.data?.status) throw new Error('The platform readiness check returned an invalid response.');
      return payload.data;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  });

  const dashboard = data?.data;
  const systemHealth = dashboard?.systemHealth;
  const systemHealthChecks = systemHealth
    ? [
        { label: 'API', value: systemHealth.api },
        { label: `Database (${systemHealth.database.toUpperCase()})`, value: systemHealth.databaseStatus },
        { label: 'Private storage', value: systemHealth.privateStorageStatus },
        { label: 'Public media', value: systemHealth.publicMediaStatus },
      ]
    : [];
  const systemHealthy = systemHealthChecks.length > 0 && systemHealthChecks.every((check) =>
    check.value === 'available' || check.value === 'connected',
  );
  const healthStatus = !systemHealth
    ? readiness?.status === 'not_ready'
      ? 'Degraded'
      : !livenessError && !readinessError && liveness === 'alive' && readiness?.status === 'ready'
        ? 'Operational'
        : 'Monitoring Required'
    : systemHealth.api !== 'available'
      ? 'Service Unavailable'
      : systemHealthy
        ? 'Operational'
        : 'Degraded';
  const healthStatusClass = `is-${healthStatus.toLowerCase().replaceAll(' ', '-')}`;
  const activeCentreId = isAdminCentreId(activeTab) ? activeTab : null;
  const activeCentreModules = activeCentreId
    ? ADMIN_CENTRE_MODULES[activeCentreId].filter((item) => canAccessDashboardItem(item, permissions))
    : [];
  const activeCentreModule = activeCentreId
    ? activeCentreModules.some((item) => item.id === selectedCentreModules[activeCentreId])
      ? selectedCentreModules[activeCentreId]
      : activeCentreModules[0]?.id
    : undefined;
  return (
    <DashboardLayout
      title="Administration Console"
      roleLabel={user ? ROLE_DISPLAY_NAMES[user.role] : 'Administrator'}
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={navigateToTab}
      onNotificationsClick={permissions.includes('admin:dashboard:read') ? () => navigateToTab('notifications') : undefined}
      notificationsActive={activeTab === 'people-centre' && activeCentreModule === 'notifications'}
      notificationCount={notificationsData?.data?.filter((item) => !item.isRead).length ?? 0}
      footerStatus={(
        <div
          className={`hb-system-status ${healthStatusClass}`}
          role="status"
          aria-label={`Platform Health: ${healthStatus}`}
          title={`Platform Health: ${healthStatus}`}
        >
            <span className="hb-system-status-indicator" aria-hidden="true" />
            <span className="hb-system-status-summary">
              <strong>Platform Health</strong>
              <small>{healthStatus}</small>
            </span>
        </div>
      )}
      variant="admin"
    >
      <Suspense fallback={<div role="status" className="hb-admin-panel space-y-4 rounded-xl border p-6"><span className="sr-only">Loading administration module.</span><div className="hb-skeleton h-5 w-1/4"/><div className="hb-skeleton h-24 w-full"/></div>}>
      {activeTab === 'overview' && (
        <AdminDashboardOverview
          data={dashboard}
          isPending={isPending}
          isFetching={isFetching}
          isError={isError}
          error={error}
          onRetry={() => void refetch()}
          onNavigate={navigateToTab}
          permissions={permissions}
          activityRange={dashboardRange}
          onApplyActivityRange={setDashboardRange}
        />
      )}

      {activeTab === 'publishing-centre' && <UnifiedPublishingCentre request={publishingRequest} />}
      {activeCentreId && activeCentreModule && (
        <AdminCentreNavigation
          centreId={activeCentreId}
          activeModuleId={activeCentreModule}
          onSelect={(moduleId) => selectCentreModule(activeCentreId, moduleId)}
          permissions={permissions}
        />
      )}
      {activeCentreModule === 'notifications' && <AdminNotificationsPanel />}
      {activeCentreModule === 'communications' && <AdminCommunicationCentre />}
      {activeCentreModule === 'users' && <AdminUsersPanel />}
      {activeCentreModule === 'community-comments' && <AdminCommentModerationPanel />}
      {activeCentreModule === 'financials' && <AdminFinancialsPanel />}
      {activeCentreModule === 'financial-reports' && <AdminFinancialReportsPanel />}
      {activeCentreModule === 'contribution-verification' && <AdminContributionVerificationPanel />}
      {activeCentreModule === 'bank-transfers' && <AdminBankTransfersPanel />}
      {activeCentreModule === 'support-contributions' && <AdminContributionReviewPanel />}
      {activeCentreModule === 'outreach' && <AdminOutreachAndNewsPanel />}
      {activeCentreModule === 'safeguarding' && <AdminSafeguardingAndSettingsPanel mode="safeguarding" />}
      {activeCentreModule === 'documents' && (
        <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading Document Centre…</div>}>
          <AdminDocumentCentre />
        </Suspense>
      )}
      {activeCentreModule === 'audit' && <AdminAuditPanel />}
      {activeCentreModule === 'settings' && <AdminSafeguardingAndSettingsPanel mode="settings" />}
      {activeCentreModule === 'system-configuration' && <AdminSafeguardingAndSettingsPanel mode="configuration" />}
      {activeCentreModule === 'security' && <MfaSettingsPanel />}
      {activeCentreModule === 'service-status' && (
        <section className="hb-admin-panel space-y-4 rounded-xl border p-5 sm:p-6" aria-labelledby="service-status-heading">
          <div><p className="text-xs font-bold uppercase tracking-[.14em] text-[var(--hb-accent-strong)]">Governance, Operations & Institutional Oversight</p><h1 id="service-status-heading" className="mt-2 text-2xl font-semibold">Service Status</h1><p className="mt-1 text-sm text-[var(--hb-muted)]">Live availability checks for configured platform services.</p></div>
          {systemHealth ? <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{systemHealthChecks.map((check) => <div key={check.label} className="rounded-lg border border-[var(--hb-admin-border)] p-4"><p className="text-xs text-[var(--hb-muted)]">{check.label}</p><p className="mt-2 font-semibold capitalize">{check.value === 'available' || check.value === 'connected' ? 'Operational' : check.value === 'unavailable' || check.value === 'disconnected' ? 'Unavailable' : 'Unknown'}</p></div>)}</div><p className="text-xs text-[var(--hb-muted)]">Last checked {formatHealthTimestamp(systemHealth.checkedAt)}</p></> : <p role="status" className="text-sm text-[var(--hb-muted)]">{livenessPending ? 'Checking service availability…' : livenessError || readinessError ? 'One or more health checks could not be completed. Status is unknown.' : 'Detailed service checks are not available.'}</p>}
        </section>
      )}
      </Suspense>
    </DashboardLayout>
  );
}
