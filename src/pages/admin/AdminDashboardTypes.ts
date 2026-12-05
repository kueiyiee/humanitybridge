export interface AdminDashboardData {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    administratorUsers: number;
    pendingUserVerification: number;
    failedLoginAttempts24h: number;
    activeCoordinators: number;
    verifiedCases: number;
    pendingCases: number;
    storiesAwaitingModeration: number;
    pendingBankTransfers: number;
    pendingContributionsVerification: number;
    pendingSupportContributions: number;
    activeCampaigns: number;
    completedCampaigns: number;
    confirmedDonationsCount: number;
    confirmedDonationsByCurrency: Array<{ currency: string; count: number; total: number }>;
    confirmedDistributionCount: number;
    totalFundsDistributedUsd: number;
    outstandingAssistanceRequests: number;
    openSafeguardingAlerts: number;
    pendingCommunityComments: number;
    publishedStories: number;
  };
  systemHealth: {
    api: string;
    database: string;
    status: string;
    databaseStatus: string;
    privateStorageStatus: string;
    publicMediaStatus: string;
    checkedAt: string;
  } | null;
  activityRange: { from: string; to: string };
  monthlyActivity: Array<{
    month: string;
    verifiedContributions: number;
    confirmedDistributions: number;
    publishedStories: number;
  }>;
  caseStatusBreakdown: Array<{ status: string; count: number }>;
  recentAudit: Array<{
    id: number;
    action: string;
    resourceType: string;
    resourceId: string | null;
    actorRole: string | null;
    createdAt: string;
  }>;
}
