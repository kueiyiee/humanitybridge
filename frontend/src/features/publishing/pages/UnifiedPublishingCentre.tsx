import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { CmsContentType } from '../../../../../packages/shared/types/index';
import { ArrowRight, BookOpen, Sparkles } from 'lucide-react';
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

export type PublishingCategoryId =
  | 'general-post'
  | 'news-announcement'
  | 'story'
  | 'campaigns'
  | 'community-update';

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
  const [activeCategory, setActiveCategory] = useState<PublishingCategoryId | null>(null);
  const [mountedCategories, setMountedCategories] = useState<PublishingCategoryId[]>([]);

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

  const proceed = () => {
    if (!selectedCategory || !availableCategories.some((category) => category.id === selectedCategory)) return;
    setActiveCategory(selectedCategory);
    setMountedCategories((current) => current.includes(selectedCategory) ? current : [...current, selectedCategory]);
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
    }
  };

  const activeLabel = PUBLISHING_CATEGORIES.find((category) => category.id === activeCategory)?.label;
  const selectClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 dark:border-slate-700 dark:bg-[#071324] dark:text-white';
  const buttonClass = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition hover:bg-[#123b5d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 dark:bg-[#00BCEB] dark:text-[#071324] dark:hover:bg-cyan-300';

  return (
    <div className="space-y-6">
      <header className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-cyan-800 dark:text-cyan-300">Content & Publishing</p>
        <h1 className="mt-2 font-editorial text-2xl font-semibold text-slate-950 dark:text-white sm:text-3xl">Unified Publishing Centre</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Create, review, manage and publish HumanityBridge SS content from one workspace.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label htmlFor="publishing-category" className="space-y-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
            What would you like to manage?
            <select
              id="publishing-category"
              className={selectClass}
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value as PublishingCategoryId)}
            >
              {availableCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </label>
          <button type="button" className={buttonClass} onClick={proceed} disabled={!selectedCategory}>
            Proceed <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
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
