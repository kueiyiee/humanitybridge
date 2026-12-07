import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { CmsContentType } from '../../../../../packages/shared/types/index';
import { BookOpen, Sparkles } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';

const ContentStudioPanel = lazy(() =>
  import('./ContentStudioPanel').then((module) => ({ default: module.ContentStudioPanel })),
);
const AdminCampaignsPanel = lazy(() =>
  import('../../administration/pages/AdminOperationsPanels').then((module) => ({ default: module.AdminCampaignsPanel })),
);
const AdminStoriesPanel = lazy(() =>
  import('../../administration/pages/AdminOperationsPanels').then((module) => ({ default: module.AdminStoriesPanel })),
);
const HeroBackgroundMediaPanel = lazy(() =>
  import('./HeroBackgroundMediaPanel').then((module) => ({ default: module.HeroBackgroundMediaPanel })),
);

export type PublishingCategoryId =
  | 'general-post'
  | 'news-announcement'
  | 'story'
  | 'campaigns'
  | 'community-update'
  | 'hero-background';

interface PublishingCategory {
  id: PublishingCategoryId;
  label: string;
  permissions: string[];
}

export const PUBLISHING_CATEGORIES: PublishingCategory[] = [
  { id: 'general-post', label: 'General Post', permissions: ['admin:news:manage'] },
  { id: 'news-announcement', label: 'News & Announcement', permissions: ['admin:news:manage'] },
  { id: 'story', label: 'Story', permissions: ['admin:stories:moderate'] },
  { id: 'campaigns', label: 'Campaigns', permissions: ['admin:campaigns:manage'] },
  { id: 'community-update', label: 'Community Update', permissions: ['admin:news:manage'] },
  { id: 'hero-background', label: 'Hero Background Media', permissions: ['admin:settings:manage'] },
];

export const PUBLISHING_NAV_PERMISSIONS = Array.from(
  new Set(PUBLISHING_CATEGORIES.flatMap((category) => category.permissions)),
);

export const PUBLISHING_LEGACY_TABS: Record<string, PublishingCategoryId> = {
  'content-studio': 'general-post',
  stories: 'story',
  campaigns: 'campaigns',
};

interface UnifiedPublishingCentreProps {
  request?: { category: PublishingCategoryId; revision: number } | null;
}

function categoryPermissionsMet(category: PublishingCategory, permissions: string[]): boolean {
  return category.permissions.some((permission) => permissions.includes(permission));
}

export function UnifiedPublishingCentre({ request }: UnifiedPublishingCentreProps) {
  const { permissions } = useAuth();
  const availableCategories = useMemo(
    () => PUBLISHING_CATEGORIES.filter((category) => categoryPermissionsMet(category, permissions)),
    [permissions],
  );
  const [selectedCategory, setSelectedCategory] = useState<PublishingCategoryId | ''>(
    () => availableCategories[0]?.id || '',
  );
  const [activeCategory, setActiveCategory] = useState<PublishingCategoryId | null>(
    () => availableCategories[0]?.id || null,
  );
  const [mountedCategories, setMountedCategories] = useState<PublishingCategoryId[]>(
    () => availableCategories[0] ? [availableCategories[0].id] : [],
  );

  useEffect(() => {
    if (!selectedCategory || !availableCategories.some((category) => category.id === selectedCategory)) {
      setSelectedCategory(availableCategories[0]?.id || '');
    }
    if (activeCategory && !availableCategories.some((category) => category.id === activeCategory)) {
      setActiveCategory(null);
      setMountedCategories((current) => current.filter((category) =>
        availableCategories.some((available) => available.id === category),
      ));
    }
  }, [activeCategory, availableCategories, selectedCategory]);

  useEffect(() => {
    if (!request || !availableCategories.some((category) => category.id === request.category)) return;
    setSelectedCategory(request.category);
    setActiveCategory(request.category);
    setMountedCategories((current) => current.includes(request.category) ? current : [...current, request.category]);
  }, [request?.revision, request?.category, availableCategories]);

  const selectWorkspace = (category: PublishingCategoryId) => {
    if (!availableCategories.some((available) => available.id === category)) return;
    setSelectedCategory(category);
    setActiveCategory(category);
    setMountedCategories((current) => current.includes(category) ? current : [...current, category]);
  };

  const contentStudio = (contentTypes?: CmsContentType[]) => (
    <ContentStudioPanel embedded initialContentTypes={contentTypes} />
  );

  const renderWorkspace = (category: PublishingCategoryId) => {
    switch (category) {
      case 'general-post':
        return contentStudio(['GENERAL_POST', 'PUBLICATION']);
      case 'story':
        return (
          <Suspense fallback={<div role="status" className="rounded-xl border p-6 text-sm">Loading story management…</div>}>
            <AdminStoriesPanel />
          </Suspense>
        );
      case 'campaigns':
        return (
          <Suspense fallback={<div role="status" className="rounded-xl border p-6 text-sm">Loading campaign management…</div>}>
            <AdminCampaignsPanel />
          </Suspense>
        );
      case 'news-announcement':
        return contentStudio(['NEWS_ANNOUNCEMENT', 'ANNOUNCEMENT']);
      case 'community-update':
        return contentStudio(['COMMUNITY_UPDATE']);
      case 'hero-background':
        return (
          <Suspense fallback={<div role="status" className="rounded-xl border p-6 text-sm">Loading hero media manager…</div>}>
            <HeroBackgroundMediaPanel />
          </Suspense>
        );
    }
  };

  const activeLabel = PUBLISHING_CATEGORIES.find((category) => category.id === activeCategory)?.label;
  const selectClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 dark:border-slate-700 dark:bg-[#071324] dark:text-white';

  return (
    <div className="space-y-6">
      <header className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-cyan-800 dark:text-cyan-300">Content & Publishing</p>
        <h1 className="mt-2 font-editorial text-2xl font-semibold text-slate-950 dark:text-white sm:text-3xl">Unified Publishing Centre</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Create, review, manage and publish HumanityBridge SS content from one workspace.
        </p>
        <ol aria-label="Publishing workflow" className="mt-5 grid gap-2 sm:grid-cols-4">
          {[
            { step: '01', label: 'Create draft', detail: 'Save and edit privately' },
            { step: '02', label: 'Submit for review', detail: 'Send to an authorised reviewer' },
            { step: '03', label: 'Approve', detail: 'Record an accountable decision' },
            { step: '04', label: 'Publish', detail: 'Make approved content public' },
          ].map((item) => (
            <li key={item.step} className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#071324]">
              <span className="text-[10px] font-bold tracking-[0.14em] text-cyan-800 dark:text-cyan-300">{item.step}</span>
              <span className="mt-1 block text-sm font-semibold text-slate-900 dark:text-white">{item.label}</span>
              <span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">{item.detail}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Approval and publication are separate actions. A saved draft or approved item is not public until an authorised publisher completes publication. Every decision is subject to server-side permissions and recorded in the audit history.
        </p>
        <div className="mt-5 max-w-2xl">
          <label htmlFor="publishing-category" className="space-y-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Choose what you want to publish or manage
            <select
              id="publishing-category"
              className={selectClass}
              value={selectedCategory}
              disabled={availableCategories.length === 0}
              onChange={(event) => selectWorkspace(event.target.value as PublishingCategoryId)}
            >
              {availableCategories.length === 0
                ? <option value="">No publishing workspace is available for your account</option>
                : availableCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </label>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Choose a content type to open its workspace immediately. You can switch types here at any time.</p>
        </div>
      </header>

      {activeCategory ? (
        <section aria-label={`${activeLabel} workspace`} className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Sparkles className="h-4 w-4 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
            <span>Current workspace:</span>
            <strong className="text-slate-800 dark:text-slate-100">{activeLabel}</strong>
          </div>
          <Suspense fallback={<div role="status" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0D223D]"><span className="sr-only">Loading publishing workspace.</span><div className="hb-skeleton h-5 w-1/4" /><div className="hb-skeleton h-24 w-full" /></div>}>
            {mountedCategories.map((category) => (
              <div key={category} hidden={category !== activeCategory}>
                {renderWorkspace(category)}
              </div>
            ))}
          </Suspense>
        </section>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-8 text-center dark:border-slate-700 dark:bg-[#0D223D]/70">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">Choose a publishing workspace</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600 dark:text-slate-400">
            Select a category above to open its existing content records and permission-controlled management tools.
          </p>
        </div>
      )}
    </div>
  );
}
