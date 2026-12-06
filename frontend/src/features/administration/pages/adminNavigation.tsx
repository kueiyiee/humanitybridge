import {
  Bell,
  BookOpen,
  DollarSign,
  FileCheck2,
  Files,
  Handshake,
  Inbox,
  Landmark,
  LayoutDashboard,
  MessageCircle,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { DashboardNavItem } from '../../../layouts/DashboardLayout';
import { PUBLISHING_NAV_PERMISSIONS } from '../../publishing/pages/UnifiedPublishingCentre';

export type AdminCentreId =
  | 'community-centre'
  | 'finance-centre'
  | 'people-centre'
  | 'governance-centre'
  | 'system-administration';

const COMMUNITY_MODULES: DashboardNavItem[] = [
  { id: 'community-comments', label: 'Community Engagement & Comments', icon: <MessageCircle className="h-4 w-4" />, permission: 'admin:stories:moderate' },
  { id: 'communications', label: 'Communication & Correspondence', icon: <Inbox className="h-4 w-4" />, permission: 'admin:outreach:manage' },
  { id: 'support-contributions', label: 'Well-wisher Relations', icon: <DollarSign className="h-4 w-4" />, permission: 'admin:donations:reconcile' },
  { id: 'outreach', label: 'Outreach & Public Relations', icon: <Handshake className="h-4 w-4" />, permissions: ['admin:outreach:manage', 'admin:news:manage', 'admin:news:publish', 'admin:assistance:manage', 'admin:announcements:manage'] },
];

const FINANCE_MODULES: DashboardNavItem[] = [
  { id: 'financials', label: 'Financial Overview & Ledger', icon: <DollarSign className="h-4 w-4" />, permission: 'admin:donations:reconcile' },
  { id: 'bank-transfers', label: 'Banking & Transaction Evidence', icon: <Landmark className="h-4 w-4" />, permission: 'admin:donations:reconcile' },
  { id: 'contribution-verification', label: 'Contribution Verification', icon: <FileCheck2 className="h-4 w-4" />, permission: 'admin:donations:reconcile' },
  { id: 'financial-reports', label: 'Financial Reports', icon: <Files className="h-4 w-4" />, permission: 'admin:donations:reconcile' },
];

const PEOPLE_MODULES: DashboardNavItem[] = [
  { id: 'users', label: 'Personnel & Coordinators', icon: <Users className="h-4 w-4" />, permission: 'admin:users:manage' },
  { id: 'notifications', label: 'Notifications & Alerts', icon: <Bell className="h-4 w-4" />, permission: 'admin:dashboard:read' },
];

const GOVERNANCE_MODULES: DashboardNavItem[] = [
  { id: 'safeguarding', label: 'Safeguarding & Privacy', icon: <ShieldAlert className="h-4 w-4" />, permission: 'admin:safeguarding:manage' },
  { id: 'documents', label: 'Document Centre', icon: <Files className="h-4 w-4" />, permission: 'admin:documents:manage' },
  { id: 'audit', label: 'Audit & Accountability', icon: <ShieldAlert className="h-4 w-4" />, permission: 'admin:audit:read' },
  { id: 'security', label: 'Security & Multi-Factor Authentication', icon: <ShieldAlert className="h-4 w-4" />, permission: 'admin:settings:manage' },
];

const SYSTEM_MODULES: DashboardNavItem[] = [
  { id: 'settings', label: 'Institutional Settings', icon: <Settings className="h-4 w-4" />, permission: 'admin:settings:manage' },
  { id: 'system-configuration', label: 'System Configuration', icon: <Settings className="h-4 w-4" />, permission: 'admin:settings:manage' },
  { id: 'service-status', label: 'Service Status', icon: <Landmark className="h-4 w-4" />, permission: 'admin:settings:manage' },
];

export const ADMIN_CENTRE_MODULES: Record<AdminCentreId, DashboardNavItem[]> = {
  'community-centre': COMMUNITY_MODULES,
  'finance-centre': FINANCE_MODULES,
  'people-centre': PEOPLE_MODULES,
  'governance-centre': GOVERNANCE_MODULES,
  'system-administration': SYSTEM_MODULES,
};

function permissionsForItems(items: DashboardNavItem[]): string[] {
  return Array.from(new Set(items.flatMap((item) => [
    ...(item.permission ? [item.permission] : []),
    ...(item.permissions || []),
  ])));
}

export const ADMIN_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Executive Overview', icon: <LayoutDashboard className="h-4 w-4" />, permission: 'admin:dashboard:read' },
  { id: 'publishing-centre', label: 'Unified Publishing Centre', icon: <BookOpen className="h-4 w-4" />, permissions: PUBLISHING_NAV_PERMISSIONS },
  { id: 'community-centre', label: 'Community & Engagement Centre', icon: <MessageCircle className="h-4 w-4" />, permissions: permissionsForItems(COMMUNITY_MODULES) },
  { id: 'finance-centre', label: 'Finance & Contributions Centre', icon: <Landmark className="h-4 w-4" />, permissions: permissionsForItems(FINANCE_MODULES) },
  { id: 'people-centre', label: 'People & Operations Centre', icon: <Users className="h-4 w-4" />, permissions: permissionsForItems(PEOPLE_MODULES) },
  { id: 'governance-centre', label: 'Governance & Security Centre', icon: <ShieldAlert className="h-4 w-4" />, permissions: permissionsForItems(GOVERNANCE_MODULES) },
  { id: 'system-administration', label: 'System Administration', icon: <Settings className="h-4 w-4" />, permissions: permissionsForItems(SYSTEM_MODULES) },
];

export function isAdminCentreId(id: string): id is AdminCentreId {
  return Object.prototype.hasOwnProperty.call(ADMIN_CENTRE_MODULES, id);
}

export function centreForModule(moduleId: string): AdminCentreId | undefined {
  return (Object.keys(ADMIN_CENTRE_MODULES) as AdminCentreId[]).find((centreId) =>
    ADMIN_CENTRE_MODULES[centreId].some((item) => item.id === moduleId),
  );
}
