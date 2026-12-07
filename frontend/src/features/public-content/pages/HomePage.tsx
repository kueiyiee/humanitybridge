import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpenCheck,
  CalendarDays,
  CircleDollarSign,
  HandHeart,
  MapPin,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { apiRequest } from '../../../services/api';
import {
  getPublicImpactSummary,
  getPublicOverview,
  publicOverviewQueryKey,
  type PublicOverviewResponse,
} from '../../../services/publicContent';
import { ResilientImage } from '../../../components/ResilientImage';
import { MotionReveal } from '../../../components/motion/MotionPrimitives';
import type { CampaignCurrency } from '../../../../../packages/shared/types/index';

interface PublicCase {
  id: number;
  referenceCode: string;
  title: string;
  publicSummary: string;
  assistanceNeeded: string;
  urgencyLevel: string;
  estimatedCostUsd: number;
  verifiedAt: string | null;
  categoryName: string;
  regionName: string;
  country: string;
}

interface PublicAnnouncement {
  id: number;
  slug: string;
  title: string;
  summary: string;
  publishedAt: string | null;
  href: string;
}

type PublicAnnouncementRecord = Omit<PublicAnnouncement, 'href'>;

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(value);
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCampaignAmount(value: number, currency: CampaignCurrency): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function getFundingProgress(raisedAmount: number, targetAmount: number): number {
  if (targetAmount <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((raisedAmount / targetAmount) * 100)));
}

const TRUST_PRINCIPLE_ICONS = [BookOpenCheck, BadgeCheck, CircleDollarSign, ShieldCheck];
type HeroBackgroundPhoto = PublicOverviewResponse['heroBackgrounds']['images'][number];

function HomepageHeroBackground({
  collectionId,
  images,
  fallbackImages,
}: {
  collectionId: number | null;
  images: HeroBackgroundPhoto[];
  fallbackImages: HeroBackgroundPhoto[];
}) {
  const [imageIndex, setImageIndex] = React.useState(0);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const [failedMediaIds, setFailedMediaIds] = React.useState<Set<number>>(() => new Set());

  React.useEffect(() => {
    setFailedMediaIds(new Set());
    setImageIndex(0);
  }, [collectionId]);

  React.useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  const availableCurrent = images.filter((image) => !failedMediaIds.has(image.mediaId));
  const availableFallback = fallbackImages.filter((image) => !failedMediaIds.has(image.mediaId));
  const slides = availableCurrent.length ? availableCurrent : availableFallback;

  React.useEffect(() => {
    setImageIndex((current) => slides.length ? current % slides.length : 0);
    if (reducedMotion || slides.length < 2) return;
    const timer = window.setInterval(() => {
      setImageIndex((current) => (current + 1) % slides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length]);

  if (!slides.length) return null;
  const activeImage = slides[imageIndex] ?? slides[0];

  return (
    <div
      className="hb-home-hero-media"
      role={activeImage.altText ? 'img' : undefined}
      aria-label={activeImage.altText || undefined}
    >
      {slides.map((image, index) => (
        <img
          key={image.mediaId}
          src={image.url}
          alt=""
          aria-hidden="true"
          className={`hb-home-hero-image${index === imageIndex ? ' is-active' : ''}${reducedMotion ? ' is-static' : ''}`}
          style={{ objectPosition: `${image.focalX}% ${image.focalY}%` }}
          onError={() => setFailedMediaIds((current) => new Set(current).add(image.mediaId))}
        />
      ))}
      <div className="hb-home-hero-shade" />
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  headingId,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: { label: string; to: string };
  headingId?: string;
}) {
  return (
    <div className="mb-9 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#52745d]">{eyebrow}</p>
        <h2 id={headingId} className="mt-3 font-editorial text-3xl font-semibold leading-tight tracking-tight text-[#183b2b] sm:text-4xl">
          {title}
        </h2>
        {description && <p className="mt-3 max-w-xl text-base leading-7 text-[#59675d]">{description}</p>}
      </div>
      {action && (
        <Link
          to={action.to}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold text-[#24583b] transition-colors hover:text-[#173d29] focus-visible:outline"
        >
          {action.label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#e5e5dc] bg-white/80 px-6 py-10 text-center text-sm leading-6 text-[#657168] sm:px-10">
      {children}
    </div>
  );
}

function SectionError({ children }: { children: React.ReactNode }) {
  return (
    <EmptyState>
      <span role="status">{children}</span>
    </EmptyState>
  );
}

export function HomePage() {
  const {
    data: overviewResult,
    isLoading: overviewLoading,
    isError: overviewError,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: publicOverviewQueryKey,
    queryFn: getPublicOverview,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
  const {
    data: impactResult,
    isLoading: impactLoading,
    isError: impactError,
  } = useQuery({
    queryKey: ['public-impact', 'all'],
    queryFn: getPublicImpactSummary,
    staleTime: 15_000,
    retry: false,
  });
  const {
    data: caseResult,
    isLoading: casesLoading,
    isError: casesError,
    refetch: refetchCases,
  } = useQuery({
    queryKey: ['homepage-public-cases'],
    queryFn: () => apiRequest<PublicCase[]>('/cases'),
  });
  const {
    data: announcementResult,
    isLoading: announcementsLoading,
    isError: announcementsError,
    refetch: refetchAnnouncements,
  } = useQuery({
    queryKey: ['homepage-public-announcements'],
    queryFn: async () => {
      const [news, legacyAnnouncements] = await Promise.all([
        apiRequest<PublicAnnouncementRecord[]>('/cms-content/NEWS_ANNOUNCEMENT?limit=3'),
        apiRequest<PublicAnnouncementRecord[]>('/cms-content/ANNOUNCEMENT?limit=3'),
      ]);
      return [
        ...news.data.map((item) => ({ ...item, href: `/news/${item.slug}` })),
        ...legacyAnnouncements.data.map((item) => ({ ...item, href: `/announcements/${item.slug}` })),
      ]
        .sort((left, right) => new Date(right.publishedAt || 0).getTime() - new Date(left.publishedAt || 0).getTime())
        .slice(0, 3);
    },
    staleTime: 60_000,
  });

  const overview = overviewResult?.data;
  const siteContent = overview?.siteContent;
  const heroHeadlineLines = siteContent?.hero.headline.match(/^(.+?[.!?])\s+(.+)$/);
  const impact = impactResult?.data;
  const stories = overview?.featuredStories || [];
  const campaigns = overview?.featuredCampaigns || [];
  const cases = caseResult?.data || [];
  const announcements = announcementResult || [];

  return (
    <div className="hb-home">
      {(overviewLoading || overviewError || siteContent) && (
      <section className="hb-home-hero overflow-hidden">
        <HomepageHeroBackground
          collectionId={overview?.heroBackgrounds.collectionId ?? null}
          images={overview?.heroBackgrounds.images ?? []}
          fallbackImages={overview?.heroBackgrounds.fallbackImages ?? []}
        />
        <div className="hb-home-hero-inner relative z-10 mx-auto flex max-w-7xl flex-col px-5 sm:px-8 lg:px-10">
          {overviewLoading ? (
            <div className="grid gap-4" aria-label="Loading homepage content" aria-busy="true">
              <div className="h-6 w-56 animate-pulse rounded-full bg-slate-200" />
              <div className="h-28 max-w-xl animate-pulse rounded-2xl bg-slate-200" />
              <div className="h-16 max-w-lg animate-pulse rounded-xl bg-slate-200" />
            </div>
          ) : overviewError ? (
            <SectionError>
              <p>Homepage content is temporarily unavailable.</p>
              <button type="button" onClick={() => void refetchOverview()} className="mt-3 underline underline-offset-4">Retry</button>
            </SectionError>
          ) : siteContent ? (
            <>
              <div className="max-w-6xl">
                <MotionReveal trigger="mount" delay={0.06}>
                  <h1 className="hb-home-headline mt-6 font-editorial font-semibold">
                    {heroHeadlineLines ? (
                      heroHeadlineLines.slice(1).map((line) => (
                        <span className="hb-home-headline-line" key={line}>{line}</span>
                      ))
                    ) : siteContent.hero.headline}
                  </h1>
                </MotionReveal>
                <MotionReveal trigger="mount" delay={0.12}>
                  <p className="hb-home-copy mt-6 max-w-2xl text-base leading-7 sm:text-lg sm:leading-8">
                    {siteContent.hero.description}
                  </p>
                </MotionReveal>
                <MotionReveal trigger="mount" delay={0.18}>
                  <div className="hb-home-actions mt-8 flex flex-col gap-3 sm:flex-row">
                    <Link
                      to={siteContent.hero.primaryAction.path}
                      className="hb-home-primary-action inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {siteContent.hero.primaryAction.label}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to={siteContent.hero.secondaryAction.path}
                      className="hb-home-secondary-action inline-flex min-h-12 items-center justify-center rounded-full border px-5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {siteContent.hero.secondaryAction.label}
                    </Link>
                  </div>
                </MotionReveal>
              </div>

            </>
          ) : null}
        </div>
      </section>
      )}

      <section className="hb-impact-overview" aria-labelledby="homepage-impact-heading">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-10">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="hb-home-eyebrow">{siteContent?.impactOverview.eyebrow || 'Public accountability'}</p>
              <h2 id="homepage-impact-heading" className="hb-impact-heading mt-2 font-editorial text-2xl font-semibold sm:text-3xl">
                {siteContent?.impactOverview.heading || 'Impact, reported with care'}
              </h2>
            </div>
            {siteContent && (
              <Link to={siteContent.impactOverview.action.path} className="hb-home-text-link inline-flex min-h-10 items-center gap-2 text-sm font-semibold">
                {siteContent.impactOverview.action.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
          {impactLoading ? (
            <div className="hb-impact-metrics" aria-label="Loading verified impact figures" aria-busy="true">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="hb-impact-card h-28 animate-pulse" />
              ))}
            </div>
          ) : impactError || !impact ? (
            <div className="hb-impact-unavailable" role="status">
              <p>Verified impact figures are temporarily unavailable. No estimate is shown.</p>
              <Link to="/impact" className="hb-home-text-link inline-flex min-h-10 items-center gap-2 font-semibold">
                Visit the Impact Centre <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : impact.reportingStatus === 'EMPTY' ? (
            <p className="hb-impact-unavailable" role="status">
              Verified public records are not yet available for impact reporting.
            </p>
          ) : (
            <>
              <dl className="hb-impact-metrics">
                <div className="hb-impact-card">
                  <dt><span className="hb-impact-icon"><UsersRound className="h-5 w-5" aria-hidden="true" /></span>People reported across verified cases</dt>
                  <dd>{formatNumber(impact.reportedPeopleAcrossCases)}</dd>
                  <p>Case totals are not deduplicated beneficiaries.</p>
                </div>
                <div className="hb-impact-card">
                  <dt><span className="hb-impact-icon"><CircleDollarSign className="h-5 w-5" aria-hidden="true" /></span>Assistance distributed (USD)</dt>
                  <dd>{formatUsd(impact.financialSummary.distributedAssistanceUsd)}</dd>
                  <p>Recorded distributions linked to eligible public cases.</p>
                </div>
                <div className="hb-impact-card">
                  <dt><span className="hb-impact-icon"><HandHeart className="h-5 w-5" aria-hidden="true" /></span>Active campaigns</dt>
                  <dd>{formatNumber(impact.activeCampaigns)}</dd>
                  <p>Campaigns currently listed as active.</p>
                </div>
                <div className="hb-impact-card">
                  <dt><span className="hb-impact-icon"><MapPin className="h-5 w-5" aria-hidden="true" /></span>Countries with publishable data</dt>
                  <dd>{formatNumber(impact.countriesCoveredCount)}</dd>
                  <p>At least {formatNumber(impact.privacyThreshold)} eligible cases are required to protect privacy.</p>
                </div>
              </dl>
              <p className="hb-impact-note">
                Figures are drawn from verified public records. People are counted across cases, not as unique individuals.
              </p>
            </>
          )}
        </div>
      </section>

      <section className="hb-home-section hb-home-campaigns" aria-labelledby="featured-campaigns-heading">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
          <SectionHeading
            eyebrow={siteContent?.campaigns.eyebrow || 'Community support'}
            title={siteContent?.campaigns.heading || 'Active campaigns'}
            description={siteContent?.campaigns.description}
            action={siteContent ? {
              label: siteContent.campaigns.action.label,
              to: siteContent.campaigns.action.path,
            } : undefined}
            headingId="featured-campaigns-heading"
          />
          {overviewLoading ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading campaigns" aria-busy="true">
              {[1, 2, 3].map((item) => <div key={item} className="hb-home-skeleton h-[25rem]" />)}
            </div>
          ) : overviewError ? (
            <SectionError>
              <p>Campaigns are temporarily unavailable.</p>
              <button type="button" onClick={() => void refetchOverview()} className="mt-3 underline underline-offset-4">Retry</button>
            </SectionError>
          ) : campaigns.length === 0 ? (
            <EmptyState>
              There are no active public campaigns at this time. Visit the Campaigns page for current updates.
            </EmptyState>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {campaigns.map((campaign, index) => {
                const progress = getFundingProgress(campaign.raisedAmount, campaign.targetAmount);
                return (
                  <MotionReveal key={campaign.id} delay={index * 0.06}>
                    <article className="hb-campaign-card flex h-full flex-col overflow-hidden">
                      <div className="hb-campaign-image relative aspect-[16/10] overflow-hidden">
                        <ResilientImage
                          src={campaign.coverImageUrl}
                          alt={campaign.coverAltText || campaign.title}
                          className="h-full w-full object-cover"
                          fallbackTitle={campaign.title}
                        />
                        <span className="hb-campaign-status">Active campaign</span>
                      </div>
                      <div className="flex flex-1 flex-col p-5 sm:p-6">
                        <p className="hb-campaign-category">{campaign.category}</p>
                        <h3 className="mt-2 font-editorial text-xl font-semibold leading-snug">
                          {campaign.title}
                        </h3>
                        <p className="mt-2 flex-1 text-sm leading-6">{campaign.summary}</p>
                        <div className="mt-5">
                          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                            <span className="font-semibold">Confirmed funding</span>
                            <span className="font-semibold tabular-nums">{progress}%</span>
                          </div>
                          <div
                            className="hb-campaign-progress"
                            role="progressbar"
                            aria-label={`${campaign.title} confirmed funding progress`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={progress}
                            aria-valuetext={`${progress}% of the fundraising target confirmed`}
                          >
                            <span style={{ width: `${progress}%` }} />
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-3">
                            <div>
                              <p className="hb-campaign-amount-label">Confirmed</p>
                              <p className="hb-campaign-amount">{formatCampaignAmount(campaign.raisedAmount, campaign.currency)}</p>
                            </div>
                            <div className="text-right">
                              <p className="hb-campaign-amount-label">Target</p>
                              <p className="hb-campaign-target">{formatCampaignAmount(campaign.targetAmount, campaign.currency)}</p>
                            </div>
                          </div>
                        </div>
                        <Link to={`/campaigns/${campaign.slug}`} className="hb-campaign-link mt-5 inline-flex min-h-11 items-center gap-2 font-semibold">
                          View campaign <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  </MotionReveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {(announcementsLoading || announcementsError || announcements.length > 0) && (
        <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10" aria-labelledby="latest-updates-heading">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#718076]">{siteContent?.updates.eyebrow || 'Updates'}</p>
              <h2 id="latest-updates-heading" className="mt-2 font-editorial text-2xl font-semibold text-[#244b33]">{siteContent?.updates.heading || 'Latest updates'}</h2>
            </div>
            {siteContent && (
              <Link to={siteContent.updates.action.path} className="inline-flex items-center gap-2 text-sm font-semibold text-[#244b33] hover:underline">
                {siteContent.updates.action.label} <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          {announcementsLoading ? (
            <div className="grid gap-4 md:grid-cols-3" aria-label="Loading latest updates" aria-busy="true">
              {[1, 2, 3].map((item) => <div key={item} className="h-40 animate-pulse rounded-xl bg-slate-200" />)}
            </div>
          ) : announcementsError ? (
            <SectionError>
              <p>Latest updates are temporarily unavailable.</p>
              <button type="button" onClick={() => void refetchAnnouncements()} className="mt-3 underline underline-offset-4">Retry</button>
            </SectionError>
          ) : announcements.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-3">
              {announcements.slice(0, 3).map((announcement) => (
              <article key={announcement.id} className="rounded-xl border border-[#e5e5dc] bg-white p-5">
                {announcement.publishedAt && <time dateTime={announcement.publishedAt} className="text-xs text-[#68776b]">{new Date(announcement.publishedAt).toLocaleDateString()}</time>}
                <h3 className="mt-2 text-lg font-semibold text-[#244b33]">{announcement.title}</h3>
                {announcement.summary && <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#68776b]">{announcement.summary}</p>}
                <Link to={announcement.href} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#244b33] hover:underline">Read update <ArrowRight className="h-4 w-4" /></Link>
              </article>
              ))}
            </div>
          ) : (
            <EmptyState>There are no published updates at this time.</EmptyState>
          )}
        </section>
      )}

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
        <SectionHeading
          eyebrow={siteContent?.stories.eyebrow || 'Community stories'}
          title={siteContent?.stories.heading || 'Published community stories'}
          description={siteContent?.stories.description}
          action={siteContent ? {
            label: siteContent.stories.action.label,
            to: siteContent.stories.action.path,
          } : undefined}
        />
        {overviewLoading ? (
          <div className="grid gap-5 md:grid-cols-3" aria-label="Loading stories">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-80 animate-pulse rounded-2xl bg-[#e9e9df]" />
            ))}
          </div>
        ) : overviewError ? (
          <SectionError>
            <p>Stories are temporarily unavailable.</p>
            <button type="button" onClick={() => void refetchOverview()} className="mt-3 underline underline-offset-4">Retry</button>
          </SectionError>
        ) : stories.length === 0 ? (
          <EmptyState>New community stories will appear here after publication and consent review.</EmptyState>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {stories.map((story, index) => (
              <MotionReveal key={story.id} delay={index * 0.06}>
                <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#e5e5dc] bg-white">
                  <div className="aspect-[8/5] overflow-hidden bg-[#e8e8de]">
                    <ResilientImage
                      src={story.coverImageUrl}
                      alt={story.coverAltText || story.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]"
                      fallbackTitle={story.title}
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#68776b]">
                      <span className="font-semibold text-[#52745d]">{story.categoryName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {story.regionName}
                      </span>
                      {story.publishedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <time dateTime={story.publishedAt} className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                            {new Date(story.publishedAt).toLocaleDateString()}
                          </time>
                        </>
                      )}
                    </div>
                    <h3 className="mt-3 font-editorial text-xl font-semibold leading-snug text-[#223b2b]">{story.title}</h3>
                    <p className="mt-2 flex-1 text-sm leading-6 text-[#657168]">{story.excerpt}</p>
                    <Link
                      to={`/stories/${story.slug}`}
                      className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#28583c] hover:text-[#173d29] focus-visible:outline"
                    >
                      Read story <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </MotionReveal>
            ))}
          </div>
        )}
      </section>

      <section className="border-y border-[#e6e5db] bg-[#f1f0e7]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
          <SectionHeading
            eyebrow={siteContent?.cases.eyebrow || 'Public case directory'}
            title={siteContent?.cases.heading || 'Verified public cases'}
            description={siteContent?.cases.description}
            action={siteContent ? {
              label: siteContent.cases.action.label,
              to: siteContent.cases.action.path,
            } : undefined}
          />
          {casesLoading ? (
            <div className="grid gap-5 md:grid-cols-2" aria-label="Loading public cases">
              {[1, 2].map((item) => (
                <div key={item} className="h-52 animate-pulse rounded-2xl bg-white/70" />
              ))}
            </div>
          ) : casesError ? (
            <SectionError>
              <p>Public case information is temporarily unavailable.</p>
              <button type="button" onClick={() => void refetchCases()} className="mt-3 underline underline-offset-4">Retry</button>
            </SectionError>
          ) : cases.length === 0 ? (
            <EmptyState>There are no public cases to display at this time. New listings will appear after review and approval.</EmptyState>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {cases.slice(0, 4).map((item, index) => (
                <MotionReveal key={item.id} delay={index * 0.06}>
                  <article className="flex h-full flex-col rounded-2xl border border-[#e4e5da] bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3b6847]">
                        <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                        Reviewed public case
                      </span>
                      <span className="rounded-full bg-[#f3f2eb] px-3 py-1 text-xs font-medium text-[#667266]">
                        {item.categoryName}
                      </span>
                    </div>
                    <h3 className="mt-4 font-editorial text-xl font-semibold leading-snug text-[#223b2b]">{item.title}</h3>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#68776b]">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.regionName}, {item.country}
                    </p>
                    <p className="mt-3 flex-1 text-sm leading-6 text-[#657168]">{item.publicSummary}</p>
                    <Link
                      to={`/cases/${item.referenceCode}`}
                      className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#28583c] hover:text-[#173d29] focus-visible:outline"
                    >
                      View case <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </article>
                </MotionReveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {siteContent && (
        <section className="hb-trust-section" aria-labelledby="trust-care-heading">
          <div className="hb-trust-inner mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
            <div className="hb-trust-intro">
              <p className="hb-trust-eyebrow">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {siteContent.accountability.eyebrow}
              </p>
              <h2 id="trust-care-heading" className="hb-trust-heading">
                {siteContent.accountability.heading}
              </h2>
              <p className="hb-trust-summary">{siteContent.accountability.description}</p>
              <nav aria-label="Trust and safeguarding resources" className="hb-trust-links">
                <Link to={siteContent.accountability.impactAction.path} className="hb-trust-link">
                  {siteContent.accountability.impactAction.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link to={siteContent.accountability.safeguardingAction.path} className="hb-trust-link">
                  {siteContent.accountability.safeguardingAction.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </nav>
            </div>
            <ul className="hb-trust-principles">
              {siteContent.accountability.principles.slice(0, 4).map((principle, index) => {
                const PrincipleIcon = TRUST_PRINCIPLE_ICONS[index] || ShieldCheck;
                return (
                  <li key={principle.title} className="hb-trust-card">
                    <div className="hb-trust-card-meta">
                      <span className="hb-trust-card-icon"><PrincipleIcon className="h-5 w-5" aria-hidden="true" /></span>
                      <span className="hb-trust-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    </div>
                    <h3>{principle.title}</h3>
                    <p>{principle.description}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {siteContent && (
        <section className="border-y border-[#d9dee1] bg-transparent">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-16 lg:grid-cols-[1fr_auto] lg:items-center lg:px-10">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#697278]">{siteContent.purpose.eyebrow}</p>
              <h2 className="mt-3 font-editorial text-3xl font-semibold leading-tight tracking-tight text-[#252a2e] sm:text-4xl">
                {siteContent.purpose.heading}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-7 text-[#697278]">{siteContent.purpose.description}</p>
            </div>
            <Link to={siteContent.purpose.action.path} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#30373c] underline decoration-[#aeb5ba] underline-offset-4 hover:text-[#111518] focus-visible:outline">
              {siteContent.purpose.action.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {siteContent && (
        <section className="bg-[#1e4932] text-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-7 px-5 py-14 sm:px-8 sm:py-16 lg:flex-row lg:items-center lg:justify-between lg:px-10">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#d7c08c]">{siteContent.participation.eyebrow}</p>
              <h2 className="mt-3 font-editorial text-3xl font-semibold leading-tight sm:text-4xl">
                {siteContent.participation.heading}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#e2e8df] sm:text-base">
                {siteContent.participation.description}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                to={siteContent.participation.primaryAction.path}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#f1e7ce] px-5 text-sm font-semibold text-[#294633] transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {siteContent.participation.primaryAction.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to={siteContent.participation.secondaryAction.path}
                className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/40 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {siteContent.participation.secondaryAction.label}
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
