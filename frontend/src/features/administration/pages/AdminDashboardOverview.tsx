import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  DollarSign,
  FileCheck2,
  HandHeart,
  Landmark,
  Megaphone,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { formatOrganizationTimestamp } from '../../../app/utils/dateTime';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts';
import { DashboardMetricCard } from '../../../components/dashboard/DashboardMetricCard';
import type { AdminDashboardData } from './AdminDashboardTypes';

interface AdminDashboardOverviewProps {
  data?: AdminDashboardData;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  onRetry: () => void;
  onNavigate: (tab: string) => void;
  permissions: string[];
  activityRange: { from: string; to: string };
  onApplyActivityRange: (range: { from: string; to: string }) => void;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTimestamp(value: string): string {
  return formatOrganizationTimestamp(value);
}

function safeMetric(value: unknown): number {
  const numericValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function displayMetric(value: unknown): string {
  const numericValue = typeof value === 'number' ? value : Number(value);
  return value === undefined || value === null || value === '' || !Number.isFinite(numericValue)
    ? '—'
    : numericValue.toLocaleString('en-GB');
}

function auditWorkspace(resourceType: string, permissions: string[]): { tab: string; label: string } | null {
  const destinations: Record<string, { tab: string; permission: string; label: string }> = {
    humanitarian_case: { tab: 'cases', permission: 'admin:cases:review', label: 'cases' },
    story: { tab: 'stories', permission: 'admin:stories:moderate', label: 'stories' },
    community_comment: { tab: 'community-comments', permission: 'admin:stories:moderate', label: 'comments' },
    campaign: { tab: 'campaigns', permission: 'admin:campaigns:manage', label: 'campaigns' },
    donation: { tab: 'financials', permission: 'admin:donations:reconcile', label: 'financial records' },
    bank_transfer: { tab: 'bank-transfers', permission: 'admin:donations:reconcile', label: 'bank transfers' },
    external_contribution: { tab: 'contribution-verification', permission: 'admin:donations:reconcile', label: 'contributions' },
    support_contribution: { tab: 'support-contributions', permission: 'admin:donations:reconcile', label: 'support submissions' },
    user: { tab: 'users', permission: 'admin:users:manage', label: 'people' },
    safeguarding_report: { tab: 'safeguarding', permission: 'admin:safeguarding:manage', label: 'safeguarding' },
    privacy_request: { tab: 'safeguarding', permission: 'admin:safeguarding:manage', label: 'privacy requests' },
    communication: { tab: 'communications', permission: 'admin:outreach:manage', label: 'communications' },
    volunteer_application: { tab: 'outreach', permission: 'admin:volunteers:manage', label: 'outreach' },
    partnership_enquiry: { tab: 'outreach', permission: 'admin:partners:manage', label: 'outreach' },
    assistance_request: { tab: 'outreach', permission: 'admin:assistance:manage', label: 'assistance requests' },
    system_settings: { tab: 'settings', permission: 'admin:settings:manage', label: 'system settings' },
    issued_document: { tab: 'documents', permission: 'admin:documents:manage', label: 'documents' },
    document_category: { tab: 'documents', permission: 'admin:documents:manage', label: 'documents' },
    document_template: { tab: 'documents', permission: 'admin:documents:manage', label: 'documents' },
    document_editor_draft: { tab: 'documents', permission: 'admin:documents:manage', label: 'documents' },
    article: { tab: 'publishing-centre', permission: 'admin:news:manage', label: 'publishing' },
    announcement: { tab: 'outreach', permission: 'admin:announcements:manage', label: 'announcements' },
    cms_content: { tab: 'publishing-centre', permission: 'admin:news:manage', label: 'publishing' },
    campaign_impact_report: { tab: 'campaigns', permission: 'admin:campaigns:manage', label: 'campaigns' },
  };
  const destination = destinations[resourceType];
  return destination && permissions.includes(destination.permission)
    ? { tab: destination.tab, label: destination.label }
    : null;
}

function formatCurrencyBreakdown(rows?: Array<{ currency: string; count: number; total: number }>): string {
  if (!Array.isArray(rows)) return 'Breakdown unavailable';
  const safeRows = rows;
  if (!safeRows.length) return 'No verified amounts recorded';
  return safeRows.map((row) => {
    const currency = typeof row?.currency === 'string' && /^[A-Z]{3}$/i.test(row.currency)
      ? row.currency.toUpperCase()
      : null;
    const total = displayMetric(row?.total);
    if (!currency) return `Amount unavailable · ${total}`;
    try {
      return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(safeMetric(row.total));
    } catch {
      return `${currency} ${total}`;
    }
  }).join(' · ');
}

const panelClass = 'hb-admin-panel rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm dark:border-slate-800 dark:bg-[#171b1e]/90 sm:p-6';

export function AdminDashboardOverview({
  data,
  isPending,
  isFetching,
  isError,
  error,
  onRetry,
  onNavigate,
  permissions,
  activityRange,
  onApplyActivityRange,
}: AdminDashboardOverviewProps) {
  const [draftRange, setDraftRange] = useState(activityRange);
  const [rangeError, setRangeError] = useState('');
  useEffect(() => setDraftRange(activityRange), [activityRange]);
  const applyActivityRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftRange.from || !draftRange.to || draftRange.from > draftRange.to) {
      setRangeError('Choose a valid start and end date.');
      return;
    }
    setRangeError('');
    onApplyActivityRange(draftRange);
  };
  const can = (permission: string) => permissions.includes(permission);
  const metrics = data?.metrics ? {
    ...data.metrics,
    totalUsers: safeMetric(data.metrics.totalUsers),
    activeUsers: safeMetric(data.metrics.activeUsers),
    inactiveUsers: safeMetric(data.metrics.inactiveUsers),
    administratorUsers: safeMetric(data.metrics.administratorUsers),
    pendingUserVerification: safeMetric(data.metrics.pendingUserVerification),
    failedLoginAttempts24h: safeMetric(data.metrics.failedLoginAttempts24h),
    activeCoordinators: safeMetric(data.metrics.activeCoordinators),
    verifiedCases: safeMetric(data.metrics.verifiedCases),
    pendingCases: safeMetric(data.metrics.pendingCases),
    storiesAwaitingModeration: safeMetric(data.metrics.storiesAwaitingModeration),
    pendingBankTransfers: safeMetric(data.metrics.pendingBankTransfers),
    pendingContributionsVerification: safeMetric(data.metrics.pendingContributionsVerification),
    pendingSupportContributions: safeMetric(data.metrics.pendingSupportContributions),
    activeCampaigns: safeMetric(data.metrics.activeCampaigns),
    completedCampaigns: safeMetric(data.metrics.completedCampaigns),
    confirmedDonationsCount: safeMetric(data.metrics.confirmedDonationsCount),
    confirmedDonationsByCurrency: Array.isArray(data.metrics.confirmedDonationsByCurrency)
      ? data.metrics.confirmedDonationsByCurrency
      : [],
    confirmedDistributionCount: safeMetric(data.metrics.confirmedDistributionCount),
    totalFundsDistributedUsd: safeMetric(data.metrics.totalFundsDistributedUsd),
    outstandingAssistanceRequests: safeMetric(data.metrics.outstandingAssistanceRequests),
    openSafeguardingAlerts: safeMetric(data.metrics.openSafeguardingAlerts),
    pendingCommunityComments: safeMetric(data.metrics.pendingCommunityComments),
    publishedStories: safeMetric(data.metrics.publishedStories),
  } : undefined;
  const monthlyActivity = Array.isArray(data?.monthlyActivity) ? data.monthlyActivity : [];
  const caseStatusBreakdown = Array.isArray(data?.caseStatusBreakdown) ? data.caseStatusBreakdown : [];
  const recentAudit = Array.isArray(data?.recentAudit) ? data.recentAudit : [];
  const queues = metrics ? [
    ...(can('admin:cases:review') ? [{ label: 'Case verification', count: metrics.pendingCases, countText: displayMetric(data?.metrics?.pendingCases), tab: 'cases', description: 'Cases awaiting review or follow-up', icon: <FileCheck2 className="h-4 w-4" /> }] : []),
    ...(can('admin:stories:moderate') ? [{ label: 'Story moderation', count: metrics.storiesAwaitingModeration, countText: displayMetric(data?.metrics?.storiesAwaitingModeration), tab: 'stories', description: 'Stories awaiting an editorial decision', icon: <BookOpen className="h-4 w-4" /> }] : []),
    ...(can('admin:stories:moderate') ? [{ label: 'Community comments', count: metrics.pendingCommunityComments, countText: displayMetric(data?.metrics?.pendingCommunityComments), tab: 'community-comments', description: 'Comments awaiting moderation', icon: <MessageSquare className="h-4 w-4" /> }] : []),
    ...(can('admin:donations:reconcile') ? [{ label: 'Contribution verification', count: metrics.pendingContributionsVerification, countText: displayMetric(data?.metrics?.pendingContributionsVerification), tab: 'contribution-verification', description: 'External contribution evidence awaiting review', icon: <DollarSign className="h-4 w-4" /> }] : []),
    ...(can('admin:donations:reconcile') ? [{ label: 'Well-wisher support', count: metrics.pendingSupportContributions, countText: displayMetric(data?.metrics?.pendingSupportContributions), tab: 'support-contributions', description: 'Support submissions awaiting review', icon: <HandHeart className="h-4 w-4" /> }] : []),
    ...(can('admin:donations:reconcile') ? [{ label: 'Bank transfer reviews', count: metrics.pendingBankTransfers, countText: displayMetric(data?.metrics?.pendingBankTransfers), tab: 'bank-transfers', description: 'Distribution records awaiting verification', icon: <Landmark className="h-4 w-4" /> }] : []),
    ...(can('admin:assistance:manage') ? [{ label: 'Assistance requests', count: metrics.outstandingAssistanceRequests, countText: displayMetric(data?.metrics?.outstandingAssistanceRequests), tab: 'outreach', description: 'Requests awaiting an administrative decision', icon: <HandHeart className="h-4 w-4" /> }] : []),
    ...(can('admin:safeguarding:manage') ? [{ label: 'Safeguarding reviews', count: metrics.openSafeguardingAlerts, countText: displayMetric(data?.metrics?.openSafeguardingAlerts), tab: 'safeguarding', description: 'Restricted reports requiring follow-up', icon: <ShieldAlert className="h-4 w-4" /> }] : []),
  ] : [];
  const pendingTotal = queues.reduce((total, item) => total + item.count, 0);
  const pendingTotalKnown = queues.every((item) => item.countText !== '—');

  return (
    <div className="hb-admin-overview space-y-7">
      <header className="hb-admin-hero hb-command-hero relative isolate overflow-hidden flex flex-col gap-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-white to-slate-100/70 p-5 shadow-sm dark:border-slate-800 dark:from-[#171b1e] dark:via-[#171b1e] dark:to-[#20272b] sm:p-7 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--hb-accent-strong)]">Platform administration</p>
          <h1 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[var(--hb-text-strong)] dark:text-white sm:text-4xl">
            Executive Overview
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
            A live view of humanitarian operations, pending decisions, and financial accountability.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data?.systemHealth && (
            <div
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200"
              role="status"
              aria-label={`Live backend data. Database ${data.systemHealth.databaseStatus}. Checked ${formatTimestamp(data.systemHealth.checkedAt)}.`}
            >
              <span className={`h-2 w-2 rounded-full ${['connected', 'available'].includes(data.systemHealth.databaseStatus) ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
              <span className="font-semibold">Live data</span>
              <span className="hidden text-emerald-800/75 dark:text-emerald-200/75 sm:inline">
                {data.systemHealth.database.toUpperCase()} · {formatTimestamp(data.systemHealth.checkedAt)}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onRetry}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isFetching ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </header>

      {metrics && (
        <section aria-label="Executive snapshot" className="hb-executive-snapshot grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 sm:grid-cols-4 sm:p-5">
          <div><p className="text-[.62rem] font-bold uppercase tracking-[.12em] text-slate-500">Pending decisions</p><p className="mt-1 font-mono-tabular text-2xl font-semibold">{pendingTotalKnown ? pendingTotal.toLocaleString() : '—'}</p></div>
          <div><p className="text-[.62rem] font-bold uppercase tracking-[.12em] text-slate-500">Verified cases</p><p className="mt-1 font-mono-tabular text-2xl font-semibold">{displayMetric(data?.metrics?.verifiedCases)}</p></div>
          <div><p className="text-[.62rem] font-bold uppercase tracking-[.12em] text-slate-500">Active campaigns</p><p className="mt-1 font-mono-tabular text-2xl font-semibold">{displayMetric(data?.metrics?.activeCampaigns)}</p></div>
          <div><p className="text-[.62rem] font-bold uppercase tracking-[.12em] text-slate-500">Verified contributions</p><p className="mt-1 font-mono-tabular text-2xl font-semibold">{displayMetric(data?.metrics?.confirmedDonationsCount)}</p><p className="mt-1 text-[10px] text-slate-500">{formatCurrencyBreakdown(Array.isArray(data?.metrics?.confirmedDonationsByCurrency) ? data.metrics.confirmedDonationsByCurrency : undefined)}</p></div>
        </section>
      )}

      <form onSubmit={applyActivityRange} className={`${panelClass} flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between`} aria-label="Filter historical dashboard activity">
        <div>
          <h2 className="text-sm font-semibold">Historical activity</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Filter verified contributions, confirmed distributions and published stories by date.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">From
            <input type="date" value={draftRange.from} onChange={(event) => setDraftRange((range) => ({ ...range, from: event.target.value }))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="grid gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">To
            <input type="date" value={draftRange.to} onChange={(event) => setDraftRange((range) => ({ ...range, to: event.target.value }))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <button type="submit" disabled={isFetching} className="min-h-10 rounded-lg bg-[#0B1F3A] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#00BCEB] dark:text-[#071324]">{isFetching ? 'Updating…' : 'Apply dates'}</button>
        </div>
        {rangeError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{rangeError}</p>}
      </form>

      {isPending && (
        <section role="status" aria-label="Loading executive overview" className="space-y-4">
          <p className="sr-only">Loading live governance data…</p>
          <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className={`${panelClass} space-y-3`}>
                <div className="hb-skeleton h-3 w-2/5" />
                <div className="hb-skeleton h-7 w-3/5" />
              </div>
            ))}
          </div>
          <div aria-hidden="true" className={`${panelClass} space-y-3`}>
            <div className="hb-skeleton h-4 w-1/4" />
            <div className="hb-skeleton h-3 w-full" />
            <div className="hb-skeleton h-3 w-4/5" />
          </div>
        </section>
      )}
      {isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          <span>{error?.message || 'Unable to load governance data.'}</span>
          <button type="button" onClick={onRetry} className="rounded-lg border border-current px-3 py-2 text-xs font-semibold">
            Try again
          </button>
        </div>
      )}
      {!isPending && !isError && !data && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          Governance data was not returned by the server.
        </div>
      )}

      {data && metrics && (
        <>
          <section aria-label="Operational metrics" className="hb-metrics-grid grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {can('admin:users:manage') && <DashboardMetricCard label="Registered users" value={displayMetric(data?.metrics?.totalUsers)} hint={`${displayMetric(data?.metrics?.activeUsers)} active · ${displayMetric(data?.metrics?.inactiveUsers)} inactive · ${displayMetric(data?.metrics?.administratorUsers)} administrators`} icon={<Users className="h-4 w-4" />} tone="neutral" actionLabel="Manage users" onClick={() => onNavigate('users')} />}
            {can('admin:users:manage') && <DashboardMetricCard label="Pending email verification" value={displayMetric(data?.metrics?.pendingUserVerification)} icon={<Users className="h-4 w-4" />} tone={metrics.pendingUserVerification > 0 ? 'attention' : 'neutral'} actionLabel="Manage users" onClick={() => onNavigate('users')} />}
            {can('admin:users:manage') && <DashboardMetricCard label="Active coordinators" value={displayMetric(data?.metrics?.activeCoordinators)} icon={<Users className="h-4 w-4" />} tone="success" actionLabel="Manage users" onClick={() => onNavigate('users')} />}
            {can('admin:settings:manage') && <DashboardMetricCard label="Failed sign-ins (24h)" value={displayMetric(data?.metrics?.failedLoginAttempts24h)} icon={<Activity className="h-4 w-4" />} tone={metrics.failedLoginAttempts24h > 0 ? 'attention' : 'neutral'} actionLabel="Review security settings" onClick={() => onNavigate('settings')} />}
            {can('admin:cases:review') && <DashboardMetricCard label="Verified cases" value={displayMetric(data?.metrics?.verifiedCases)} icon={<FileCheck2 className="h-4 w-4" />} tone="success" actionLabel="Review cases" onClick={() => onNavigate('cases')} />}
            {can('admin:campaigns:manage') && <DashboardMetricCard label="Active campaigns" value={displayMetric(data?.metrics?.activeCampaigns)} icon={<Megaphone className="h-4 w-4" />} tone="neutral" actionLabel="View campaigns" onClick={() => onNavigate('campaigns')} />}
            {can('admin:campaigns:manage') && <DashboardMetricCard label="Completed campaigns" value={displayMetric(data?.metrics?.completedCampaigns)} icon={<Megaphone className="h-4 w-4" />} tone="success" actionLabel="View campaigns" onClick={() => onNavigate('campaigns')} />}
            {can('admin:stories:moderate') && <DashboardMetricCard label="Stories to moderate" value={displayMetric(data?.metrics?.storiesAwaitingModeration)} icon={<BookOpen className="h-4 w-4" />} tone="attention" actionLabel="Review stories" onClick={() => onNavigate('stories')} />}
            {can('admin:stories:moderate') && <DashboardMetricCard label="Published stories" value={displayMetric(data?.metrics?.publishedStories)} icon={<BookOpen className="h-4 w-4" />} tone="success" actionLabel="View stories" onClick={() => onNavigate('stories')} />}
            {can('admin:stories:moderate') && <DashboardMetricCard label="Comments to moderate" value={displayMetric(data?.metrics?.pendingCommunityComments)} icon={<MessageSquare className="h-4 w-4" />} tone="attention" actionLabel="Moderate comments" onClick={() => onNavigate('community-comments')} />}
            {can('admin:donations:reconcile') && <DashboardMetricCard label="Transfers to review" value={displayMetric(data?.metrics?.pendingBankTransfers)} icon={<Landmark className="h-4 w-4" />} tone="attention" actionLabel="Review transfers" onClick={() => onNavigate('bank-transfers')} />}
            {can('admin:donations:reconcile') && <DashboardMetricCard label="Contributions to verify" value={displayMetric(data?.metrics?.pendingContributionsVerification)} icon={<DollarSign className="h-4 w-4" />} tone="attention" actionLabel="Verify contributions" onClick={() => onNavigate('contribution-verification')} />}
            {can('admin:donations:reconcile') && <DashboardMetricCard label="Well-wisher support reviews" value={displayMetric(data?.metrics?.pendingSupportContributions)} icon={<HandHeart className="h-4 w-4" />} tone="attention" actionLabel="Review support" onClick={() => onNavigate('support-contributions')} />}
            {can('admin:donations:reconcile') && <DashboardMetricCard label="Verified contributions" value={displayMetric(data?.metrics?.confirmedDonationsCount)} hint={formatCurrencyBreakdown(Array.isArray(data?.metrics?.confirmedDonationsByCurrency) ? data.metrics.confirmedDonationsByCurrency : undefined)} icon={<DollarSign className="h-4 w-4" />} tone="finance" actionLabel="Open financials" onClick={() => onNavigate('financials')} />}
            {can('admin:donations:reconcile') && <DashboardMetricCard label="Confirmed distributions" value={displayMetric(data?.metrics?.confirmedDistributionCount)} hint={data?.metrics?.totalFundsDistributedUsd === undefined ? 'Distribution total unavailable' : `USD ${formatCurrency(metrics.totalFundsDistributedUsd)} recorded`} icon={<HandHeart className="h-4 w-4" />} tone="finance" actionLabel="Open financials" onClick={() => onNavigate('financials')} />}
            {can('admin:assistance:manage') && <DashboardMetricCard label="Assistance requests" value={displayMetric(data?.metrics?.outstandingAssistanceRequests)} icon={<Activity className="h-4 w-4" />} tone="attention" actionLabel="Review requests" onClick={() => onNavigate('outreach')} />}
            {can('admin:safeguarding:manage') && <DashboardMetricCard label="Safeguarding reviews" value={displayMetric(data?.metrics?.openSafeguardingAlerts)} hint="Restricted to administrators" icon={<ShieldAlert className="h-4 w-4" />} tone="attention" actionLabel="Open safeguarding" onClick={() => onNavigate('safeguarding')} />}
          </section>

          <section aria-labelledby="admin-queue-heading" className={panelClass}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="admin-queue-heading" className="font-editorial text-lg font-semibold">Pending governance queue</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Prioritised workspaces for administrative review.</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${pendingTotal > 0 ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200' : 'bg-cyan-50 text-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200'}`}>
                {!pendingTotalKnown ? 'Queue totals unavailable' : pendingTotal > 0 ? `${pendingTotal.toLocaleString()} open items` : 'All queues clear'}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {queues.map((queue) => (
                <button
                  key={queue.tab}
                  type="button"
                  onClick={() => onNavigate(queue.tab)}
                  className="flex w-full items-center gap-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hb-accent)] dark:hover:bg-slate-900/50"
                  aria-label={`Open ${queue.label}: ${queue.count} pending`}
                >
                  <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${queue.count > 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} aria-hidden="true">
                    {queue.icon}
                  </span>
                  <span className={`min-w-10 rounded-lg px-2 py-1 text-center font-mono-tabular text-sm font-bold ${queue.count > 0 ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                    {queue.countText}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{queue.label}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{queue.description}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {(can('admin:donations:reconcile') || can('admin:stories:moderate')) && <section aria-labelledby="activity-chart-heading" className={panelClass}>
              <div className="mb-4">
                <h2 id="activity-chart-heading" className="font-editorial text-lg font-semibold">Recorded monthly activity</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Actual completed records from {activityRange.from} through {activityRange.to}. Contribution amounts remain grouped by currency above.</p>
              </div>
              <div className="hb-chart-frame h-64" role="img" aria-label="Monthly counts of verified contributions, confirmed distributions and published stories.">
                {monthlyActivity.length === 0 ? (
                  <p className="pt-8 text-sm text-slate-500 dark:text-slate-400">No activity records exist for this date range.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyActivity} margin={{ left: 8, right: 12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} tickFormatter={(month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      {can('admin:donations:reconcile') && <Bar dataKey="verifiedContributions" name="Verified contributions" fill="var(--hb-chart-primary)" radius={[4, 4, 0, 0]} />}
                      {can('admin:donations:reconcile') && <Bar dataKey="confirmedDistributions" name="Confirmed distributions" fill="var(--hb-chart-secondary)" radius={[4, 4, 0, 0]} />}
                      {can('admin:stories:moderate') && <Bar dataKey="publishedStories" name="Published stories" fill="var(--hb-chart-tertiary)" radius={[4, 4, 0, 0]} />}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>}

            {can('admin:cases:review') && <section aria-labelledby="case-status-heading" className={`${panelClass} hb-analytics-panel hb-case-analytics`}>
              <div className="mb-4">
                <h2 id="case-status-heading" className="font-editorial text-lg font-semibold">Humanitarian case status</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Current case volume grouped by workflow stage.</p>
              </div>
              <div className="hb-chart-frame h-64" role="img" aria-label="Humanitarian cases grouped by current workflow status.">
                {caseStatusBreakdown.length === 0 ? (
                  <p className="pt-8 text-sm text-slate-500 dark:text-slate-400">No case records to chart.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={caseStatusBreakdown} margin={{ left: 4, right: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                      <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Cases" fill="var(--hb-chart-primary)" radius={[5, 5, 0, 0]} animationDuration={850} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>}
          </div>

          {can('admin:audit:read') && <section aria-labelledby="recent-audit-heading" className={panelClass}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="recent-audit-heading" className="font-editorial text-lg font-semibold">Recent administrative activity</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Latest recorded governance events.</p>
              </div>
              <button type="button" onClick={() => onNavigate('audit')} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hb-accent-strong)] hover:underline dark:text-cyan-300">
                Open audit logs <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {recentAudit.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No administrative activity recorded yet.</p>
            ) : (
              <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentAudit.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{entry.action.replaceAll('_', ' ')}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {entry.resourceType}{entry.resourceId ? ` · ${entry.resourceId}` : ''} · {entry.actorRole || 'System'}
                    </span>
                    <time className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400" dateTime={entry.createdAt}>
                      {formatTimestamp(entry.createdAt)}
                    </time>
                    {auditWorkspace(entry.resourceType, permissions) && (
                      <button
                        type="button"
                        onClick={() => onNavigate(auditWorkspace(entry.resourceType, permissions)!.tab)}
                        className="text-xs font-semibold text-[var(--hb-accent-strong)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hb-accent)] dark:text-cyan-300"
                        aria-label={`Open ${auditWorkspace(entry.resourceType, permissions)!.label} workspace for ${entry.resourceType}${entry.resourceId ? ` ${entry.resourceId}` : ''}`}
                      >
                        Open workspace
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>}
        </>
      )}
    </div>
  );
}
