import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { apiRequest } from '../../../services/api';
import { ResilientImage } from '../../../components/ResilientImage';
import { PublicCommunityComments } from '../../../components/PublicCommunityComments';

interface CampaignItem {
  id: number;
  slug: string;
  title: string;
  summary: string;
  description: string;
  targetAmount: number;
  raisedAmount: number;
  currency: string;
  coverImageUrl: string | null;
  status: string;
  startDate: string;
  endDate: string;
}

export function CampaignsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['public-campaigns', status, search, page],
    queryFn: () => apiRequest<CampaignItem[], { page: number; limit: number; total: number; totalPages: number }>(
      `/campaigns?status=${encodeURIComponent(status)}&q=${encodeURIComponent(search)}&page=${page}&limit=12`,
    ),
  });

  const campaigns = data?.data || [];
  const totalPages = Math.max(1, data?.meta?.totalPages || 1);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="hb-page-intro max-w-2xl">
        <p className="hb-eyebrow">Coordinated humanitarian relief</p>
        <h1 className="hb-page-title mt-2">Campaigns</h1>
        <p className="hb-page-description mt-3">
          Campaigns connect to reviewed humanitarian needs. Published contribution totals reflect confirmed records;
          online payments are not enabled.
        </p>
      </div>

      <div className="hb-campaign-toolbar mt-8 flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search campaigns..."
            aria-label="Search campaigns"
            className="hb-themed-input w-full rounded-xl border py-3 pl-10 pr-4 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter campaigns by status">
          {['', 'ACTIVE', 'COMPLETED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => { setStatus(st); setPage(1); }}
              className={`hb-filter-pill min-h-10 rounded-xl border px-4 py-2.5 text-xs font-bold tracking-wide transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hb-accent)] ${
                status === st ? 'hb-filter-pill-active' : ''
              }`}
            >
              {st || 'All Campaigns'}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <div className="hb-empty-state mt-10 rounded-2xl border p-10 text-center sm:p-14">
          <p className="text-sm text-[#748196] dark:text-slate-400">No campaigns found matching your selection.</p>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          {campaigns.map((camp) => {
            const pct = Math.min(100, Math.round((camp.raisedAmount / Math.max(1, camp.targetAmount)) * 100));
            return (
              <article
                key={camp.id}
                className="hb-campaign-card flex flex-col overflow-hidden rounded-2xl border"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-900">
                  <ResilientImage
                    src={camp.coverImageUrl}
                    alt={camp.title}
                    className="w-full h-full object-cover"
                    fallbackTitle={camp.title}
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <p className="hb-status-label text-xs font-bold uppercase tracking-[0.14em]">{camp.status}</p>
                  <h2 className="hb-card-title mt-2 font-editorial text-xl font-semibold">
                    {camp.title}
                  </h2>
                  <p className="hb-card-copy mt-2 flex-1 text-sm leading-relaxed">
                    {camp.summary}
                  </p>
                  <div className="mt-5">
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-mono-tabular font-semibold">${camp.raisedAmount.toLocaleString()}</span>
                      <span className="hb-muted-copy font-mono-tabular">
                        of ${camp.targetAmount.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="hb-progress-fill h-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <Link
                    to={`/campaigns/${camp.slug}`}
                    className="hb-primary-action mt-5 block rounded-xl py-3 text-center text-sm font-bold transition-colors"
                  >
                    View Campaign
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!isLoading && campaigns.length > 0 && (
        <div className="mt-8 flex items-center justify-between gap-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data?.meta?.total || 0} campaigns · Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Previous campaigns page" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} aria-label="Next campaigns page" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 disabled:opacity-40 dark:border-slate-700">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface CampaignDetail extends CampaignItem {
  linkedCases: Array<{
    referenceCode: string;
    title: string;
    affectedCount: number;
    urgencyLevel: string;
    regionName: string;
  }>;
}

export function CampaignDetailsPage() {
  const { slug } = useParams();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['campaign-detail', slug],
    queryFn: () => apiRequest<CampaignDetail>(`/campaigns/${slug}`),
  });

  if (isLoading) return <div className="max-w-5xl mx-auto px-4 py-16 text-sm text-slate-500">Loading campaign...</div>;
  if (isError || !data?.data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <h1 className="font-editorial text-2xl font-semibold">Campaign not found</h1>
        <Link to="/campaigns" className="mt-4 inline-block text-sm font-semibold text-[#123F69] dark:text-[#00BCEB]">
          Return to Campaigns
        </Link>
      </div>
    );
  }

  const c = data.data;
  const pct = Math.min(100, Math.round((c.raisedAmount / Math.max(1, c.targetAmount)) * 100));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <Link
        to="/campaigns"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#748196] dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Campaigns</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <ResilientImage
              src={c.coverImageUrl}
              alt={c.title}
              className="w-full h-full object-cover"
              fallbackTitle={c.title}
            />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#16865D] dark:text-[#1FA977]">
              {c.status} Campaign
            </p>
            <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold text-[#0B1F3A] dark:text-white">
              {c.title}
            </h1>
            <div className="mt-5 space-y-4 text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              {c.description.split(/\n\n+/).map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </div>

          {(Array.isArray(c.linkedCases) ? c.linkedCases : []).length > 0 && (
            <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-editorial text-xl font-semibold mb-4">Linked Verified Cases</h2>
              <div className="space-y-3">
                {(Array.isArray(c.linkedCases) ? c.linkedCases : []).map((lc) => (
                  <Link
                    key={lc.referenceCode}
                    to={`/cases/${lc.referenceCode}`}
                    className="block p-4 rounded-xl bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 hover:border-[#00BCEB] transition-colors"
                  >
                    <p className="font-mono-tabular text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">
                      {lc.referenceCode} · {lc.regionName}
                    </p>
                    <p className="mt-1 font-medium text-[#0B1F3A] dark:text-white">{lc.title}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <p className="text-xs text-[#748196] dark:text-slate-400">Confirmed Funds Raised</p>
            <p className="mt-1 font-mono-tabular text-3xl font-semibold text-[#0B1F3A] dark:text-white">
              ${c.raisedAmount.toLocaleString()} {c.currency}
            </p>
            <p className="mt-1 text-xs font-mono-tabular text-[#748196] dark:text-slate-400">
              of ${c.targetAmount.toLocaleString()} goal ({pct}%)
            </p>
            <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-[#16865D] dark:bg-[#00BCEB]" style={{ width: `${pct}%` }} />
            </div>

            {c.status === 'ACTIVE' ? (
              <Link
                to={`/donate?campaign=${c.id}`}
                className="mt-6 block w-full text-center py-3 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-sm font-semibold hover:bg-[#123F69] transition-colors"
              >
                Donate to Campaign
              </Link>
            ) : (
              <p className="mt-6 text-xs text-slate-600 dark:text-slate-400">
                This campaign is {c.status.toLowerCase()} and no longer accepting new pledges.
              </p>
            )}
          </div>

          <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
              Transparent, privacy-respecting reporting
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#748196] dark:text-slate-400">
              The total above includes verified, confirmed contributions only. Individual supporter identities and
              donation references are kept private.
            </p>
          </div>
        </aside>
      </div>
      <PublicCommunityComments resourceType="CAMPAIGN" resourceIdentifier={c.slug} />
    </div>
  );
}
