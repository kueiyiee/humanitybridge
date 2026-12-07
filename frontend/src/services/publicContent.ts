import { apiRequest } from './api';
import type { CampaignCurrency } from '../../../packages/shared/types/index';
import type { PublicSiteContent } from '../../../packages/shared/contracts/siteContent';

export type PublicSiteContentResponse = PublicSiteContent & {
  hero: PublicSiteContent['hero'] & { imageUrl: string | null };
  updatedAt: string;
};

export interface PublicOverviewResponse {
  featuredStories: Array<{
    id: number;
    slug: string;
    title: string;
    regionName: string;
    excerpt: string;
    coverImageUrl: string | null;
    coverAltText: string | null;
    publishedAt: string | null;
    categoryName: string;
  }>;
  featuredCampaigns: Array<{
    id: number;
    slug: string;
    title: string;
    category: string;
    summary: string;
    targetAmount: number;
    raisedAmount: number;
    currency: CampaignCurrency;
    coverImageUrl: string | null;
    coverAltText: string | null;
    status: string;
  }>;
  settings: Record<string, string>;
  siteContent: PublicSiteContentResponse | null;
  heroBackgrounds: {
    collectionId: number | null;
    publishedAt: string | null;
    images: Array<{
      mediaId: number;
      altText: string;
      description: string;
      displayOrder: number;
      focalX: number;
      focalY: number;
      url: string;
    }>;
    fallbackImages: Array<{
      mediaId: number;
      altText: string;
      description: string;
      displayOrder: number;
      focalX: number;
      focalY: number;
      url: string;
    }>;
  };
}

export interface PublicImpactSummary {
  reportedPeopleAcrossCases: number;
  activeCampaigns: number;
  countriesCoveredCount: number;
  privacyThreshold: number;
  reportingStatus: 'AVAILABLE' | 'EMPTY';
  financialSummary: {
    distributedAssistanceUsd: number;
  };
}

export const publicOverviewQueryKey = ['public-overview'] as const;

export function getPublicOverview() {
  return apiRequest<PublicOverviewResponse>('/public/overview');
}

export function getPublicImpactSummary() {
  return apiRequest<PublicImpactSummary>('/public/impact/summary?period=all');
}
