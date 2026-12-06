import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { apiRequest } from '../../../services/api';

interface SupportContribution {
  id: number;
  referenceCode: string;
  targetType: string;
  storyTitle: string | null;
  caseTitle: string | null;
  caseReference: string | null;
  campaignTitle: string | null;
  contributionType: 'MONETARY' | 'IN_KIND';
  itemType: string | null;
  donorName: string;
  donorEmail: string;
  donorPhone: string | null;
  isAnonymous: boolean;
  message: string | null;
  amount: number | string | null;
  currency: string | null;
  paymentMethod: string | null;
  paymentProvider: string | null;
  paymentReference: string | null;
  paymentDate: string | null;
  hasEvidence: boolean;
  itemDescription: string | null;
  quantity: string | null;
  estimatedValue: number | string | null;
  estimatedValueCurrency: string | null;
  deliveryMethod: string | null;
  expectedDeliveryDate: string | null;
  status: string;
  reviewNotes: string | null;
  createdAt: string;
}

interface CommunityComment {
  id: number;
  resourceType: string;
  storyTitle: string | null;
  caseTitle: string | null;
  caseReference: string | null;
  campaignTitle: string | null;
  authorName: string;
  authorEmail: string;
  isAnonymous: boolean;
  commentBody: string;
  status: string;
  moderationNotes: string | null;
  createdAt: string;
}

const finalContributionStatuses = new Set(['VERIFIED', 'REJECTED', 'RECEIVED']);
const buttonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700';

function displayDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function resourceLabel(item: Pick<CommunityComment, 'resourceType' | 'storyTitle' | 'caseTitle' | 'caseReference' | 'campaignTitle'>) {
  if (item.resourceType === 'STORY') return item.storyTitle || 'Published story';
  if (item.resourceType === 'CASE') return [item.caseReference, item.caseTitle].filter(Boolean).join(' · ') || 'Verified case';
  return item.campaignTitle || 'Campaign';
}

export function AdminContributionReviewPanel() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ q: '', status: 'ALL', contributionType: 'ALL', from: '', to: '', page: 1 });
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['admin-support-contributions', filters],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(filters.page), pageSize: '25' });
      Object.entries(filters).forEach(([key, value]) => { if (value && key !== 'page') query.set(key, String(value)); });
      return apiRequest<{ items: SupportContribution[]; total: number; page: number; pageSize: number; statusCounts: Record<string, number> }>(`/admin/support-contributions?${query}`);
    },
  });
  const submissions = data?.data?.items || [];
  const pageCount = Math.max(1, Math.ceil((data?.data?.total || 0) / (data?.data?.pageSize || 25)));

  const review = async (item: SupportContribution, decision: string) => {
    const notes = (reviewNotes[item.id] || '').trim();
    if (notes.length < 8) {
      setErrorMessage('Add at least eight characters of review notes before saving a decision.');
      return;
    }
    setBusyId(item.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const response = await apiRequest(`/admin/support-contributions/${item.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reviewNotes: notes }),
      });
      setStatusMessage(response.message);
      setReviewNotes((current) => ({ ...current, [item.id]: '' }));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-support-contributions'] }),
        qc.invalidateQueries({ queryKey: ['admin-donations'] }),
        qc.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (reviewError) {
      setErrorMessage(reviewError instanceof Error ? reviewError.message : 'The support review could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.15em] text-slate-500">Community support</p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold">Well-wisher Relations</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">
            Independently verify external transfers against organisational records. Never use a submitted form or attachment alone as proof of settlement. In-kind offers are counted as received only after delivery is confirmed.
          </p>
        </div>
        <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700">
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isFetching ? 'Refreshing…' : 'Refresh submissions'}
        </button>
      </header>
      {statusMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{statusMessage}</p>}
      {errorMessage && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{errorMessage}</p>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Contribution status totals">
        {['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'RECEIVED'].map((status) => <article key={status} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D]"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{status.replaceAll('_', ' ')}</p><p className="mt-1 text-xl font-semibold tabular-nums">{(data?.data?.statusCounts?.[status] || 0).toLocaleString()}</p></article>)}
      </section>
      <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D] sm:grid-cols-2 lg:grid-cols-5" aria-label="Filter well-wisher submissions">
        <label className="text-xs font-semibold">Search<input value={filters.q} onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" placeholder="Reference, name, email" /></label>
        <label className="text-xs font-semibold">Status<select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700"><option value="ALL">All statuses</option>{['SUBMITTED','UNDER_REVIEW','ADDITIONAL_INFO_REQUIRED','VERIFIED','DISPUTED','RECEIVED','REJECTED'].map((status) => <option key={status}>{status}</option>)}</select></label>
        <label className="text-xs font-semibold">Type<select value={filters.contributionType} onChange={(event) => setFilters((current) => ({ ...current, contributionType: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700"><option value="ALL">All types</option><option value="MONETARY">External transfer</option><option value="IN_KIND">In-kind</option></select></label>
        <label className="text-xs font-semibold">From<input type="date" value={filters.from} onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" /></label>
        <label className="text-xs font-semibold">To<input type="date" value={filters.to} onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" /></label>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D223D]" aria-labelledby="support-contribution-review-heading">
        <h3 id="support-contribution-review-heading" className="border-b border-slate-200 px-5 py-4 text-sm font-bold dark:border-slate-800">Public support submissions</h3>
        {isPending ? <p role="status" className="p-5 text-sm text-slate-500">Loading support submissions…</p> :
          isError ? (
            <div role="alert" className="space-y-3 p-5 text-sm">
              <p className="text-rose-700 dark:text-rose-300">{error instanceof Error ? error.message : 'Support submissions could not be loaded.'}</p>
              <button type="button" onClick={() => void refetch()} className="min-h-11 underline underline-offset-2">Retry</button>
            </div>
          ) : !submissions.length ? <p className="p-5 text-sm text-slate-500">No records are available for the selected filters.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {submissions.map((item) => {
                const resolvedName = item.storyTitle || item.caseTitle || item.campaignTitle || 'General support';
                const isFinal = finalContributionStatuses.has(item.status);
                return (
                  <article key={item.id} className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-mono-tabular text-[11px] font-bold text-cyan-800 dark:text-cyan-300">{item.referenceCode} · {item.status.replaceAll('_', ' ')}</p>
                        <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                          {item.isAnonymous ? 'Anonymous supporter (identity restricted in public)' : item.donorName}
                        </h4>
                        <p className="mt-1 break-words text-xs text-slate-500">
                          {item.isAnonymous ? 'Contact details available only to authorised reviewers' : item.donorEmail}
                          {!item.isAnonymous && item.donorPhone ? ` · ${item.donorPhone}` : ''}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{resolvedName} · Submitted {displayDate(item.createdAt)}</p>
                      </div>
                      <span className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:border-slate-700 dark:text-slate-300">{item.contributionType === 'MONETARY' ? 'External transfer' : 'In-kind offer'}</span>
                    </div>

                    {item.contributionType === 'MONETARY' ? (
                      <div className="grid gap-2 rounded-lg bg-slate-50 p-4 text-xs dark:bg-slate-950/50 sm:grid-cols-2">
                        <p><strong>Amount:</strong> {item.amount} {item.currency}</p>
                        <p><strong>Method:</strong> {item.paymentMethod?.replaceAll('_', ' ')} · {item.paymentProvider}</p>
                        <p><strong>External reference:</strong> {item.paymentReference}</p>
                        <p><strong>Transfer date:</strong> {displayDate(item.paymentDate)}</p>
                        {item.hasEvidence && <a className="inline-flex min-h-11 items-center gap-2 font-semibold text-cyan-800 underline underline-offset-2 dark:text-cyan-300" href={`/api/v1/admin/support-contributions/${item.id}/evidence`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden="true" />Open private evidence</a>}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-slate-50 p-4 text-xs leading-5 dark:bg-slate-950/50">
                        <p><strong>Offer:</strong> {item.itemType?.replaceAll('_', ' ')} · {item.quantity}</p>
                        <p className="mt-1 whitespace-pre-wrap">{item.itemDescription}</p>
                        {item.estimatedValue && <p className="mt-1"><strong>Estimated value:</strong> {item.estimatedValue} {item.estimatedValueCurrency}</p>}
                        {item.deliveryMethod && <p className="mt-1"><strong>Delivery:</strong> {item.deliveryMethod}</p>}
                        {item.expectedDeliveryDate && <p className="mt-1"><strong>Expected:</strong> {displayDate(item.expectedDeliveryDate)}</p>}
                      </div>
                    )}
                    {item.message && <p className="whitespace-pre-wrap text-xs leading-5 text-slate-600 dark:text-slate-400"><strong>Message:</strong> {item.message}</p>}
                    {item.reviewNotes && <p className="whitespace-pre-wrap text-xs leading-5 text-slate-500"><strong>Latest review:</strong> {item.reviewNotes}</p>}

                    {!isFinal && (
                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                        <label htmlFor={`support-review-notes-${item.id}`} className="mb-1.5 block text-xs font-bold">Review notes <span aria-hidden="true">*</span></label>
                        <textarea
                          id={`support-review-notes-${item.id}`}
                          rows={2}
                          minLength={8}
                          maxLength={2000}
                          value={reviewNotes[item.id] || ''}
                          onChange={(event) => setReviewNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                          placeholder={item.contributionType === 'MONETARY' ? 'Record independent verification steps or the reason for the decision.' : 'Record the delivery check or reason for the decision.'}
                        />
                        <div className="mt-3 flex flex-wrap gap-2">
                          {['UNDER_REVIEW', 'ADDITIONAL_INFO_REQUIRED'].map((decision) => (
                            <button key={decision} type="button" disabled={busyId === item.id || (reviewNotes[item.id] || '').trim().length < 8} onClick={() => void review(item, decision)} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700">{decision.replaceAll('_', ' ')}</button>
                          ))}
                          {item.contributionType === 'MONETARY' ? (
                            <>
                              <button type="button" disabled={busyId === item.id || (reviewNotes[item.id] || '').trim().length < 8} onClick={() => void review(item, 'VERIFIED')} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Verify external transfer</button>
                              <button type="button" disabled={busyId === item.id || (reviewNotes[item.id] || '').trim().length < 8} onClick={() => void review(item, 'DISPUTED')} className="inline-flex min-h-10 items-center rounded-lg border border-amber-300 px-3 text-xs font-bold text-amber-800 disabled:opacity-50 dark:border-amber-900 dark:text-amber-300">Mark disputed</button>
                            </>
                          ) : (
                            <button type="button" disabled={busyId === item.id || (reviewNotes[item.id] || '').trim().length < 8} onClick={() => void review(item, 'RECEIVED')} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Confirm received</button>
                          )}
                          <button type="button" disabled={busyId === item.id || (reviewNotes[item.id] || '').trim().length < 8} onClick={() => void review(item, 'REJECTED')} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 text-xs font-bold text-rose-700 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300"><XCircle className="h-3.5 w-3.5" aria-hidden="true" />Reject</button>
                        </div>
                      </div>
                    )}
                    {isFinal && <p className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Final review state: {item.status.replaceAll('_', ' ')}</p>}
                  </article>
                );
              })}
            </div>
          )}
          {!isPending && !isError && <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800"><span>{(data?.data?.total || 0).toLocaleString()} submissions · Page {filters.page} of {pageCount}</span><div className="flex gap-2"><button type="button" className={buttonClass} disabled={filters.page <= 1 || isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</button><button type="button" className={buttonClass} disabled={filters.page >= pageCount || isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</button></div></footer>}
      </section>
    </div>
  );
}

export function AdminCommentModerationPanel() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ q: '', status: 'ALL', resourceType: 'ALL', from: '', to: '', page: 1 });
  const [moderationNotes, setModerationNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['admin-community-comments', filters],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(filters.page), pageSize: '25' });
      Object.entries(filters).forEach(([key, value]) => { if (value && key !== 'page') query.set(key, String(value)); });
      return apiRequest<{ items: CommunityComment[]; total: number; page: number; pageSize: number; statusCounts: Record<string, number> }>(`/admin/community-comments?${query}`);
    },
  });
  const comments = data?.data?.items || [];
  const pageCount = Math.max(1, Math.ceil((data?.data?.total || 0) / (data?.data?.pageSize || 25)));

  const moderate = async (comment: CommunityComment, decision: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN' | 'REMOVED') => {
    const notes = (moderationNotes[comment.id] || '').trim();
    if (['REJECTED', 'REMOVED'].includes(decision) && notes.length < 8) {
      setErrorMessage('Provide at least eight characters explaining a rejection or removal.');
      return;
    }
    setBusyId(comment.id);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const response = await apiRequest(`/admin/community-comments/${comment.id}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, moderationNotes: notes }),
      });
      setStatusMessage(response.message);
      setModerationNotes((current) => ({ ...current, [comment.id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-community-comments'] });
    } catch (moderationError) {
      setErrorMessage(moderationError instanceof Error ? moderationError.message : 'The moderation decision could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.15em] text-slate-500">Public conversation</p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold">Community Engagement & Comments</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">Review submitted comments before publication. Only approved comments are visible on public stories, cases and campaigns.</p>
        </div>
        <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700">
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isFetching ? 'Refreshing…' : 'Refresh comments'}
        </button>
      </header>
      {statusMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{statusMessage}</p>}
      {errorMessage && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{errorMessage}</p>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Comment moderation totals">{['PENDING','APPROVED','HIDDEN','REJECTED','REMOVED'].map((status) => <article key={status} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D]"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{status}</p><p className="mt-1 text-xl font-semibold tabular-nums">{(data?.data?.statusCounts?.[status] || 0).toLocaleString()}</p></article>)}</section>
      <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D] sm:grid-cols-2 lg:grid-cols-5" aria-label="Filter community comments">
        <label className="text-xs font-semibold">Search<input value={filters.q} onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" placeholder="Author or comment" /></label>
        <label className="text-xs font-semibold">Status<select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700"><option value="ALL">All statuses</option>{['PENDING','APPROVED','HIDDEN','REJECTED','REMOVED'].map((status) => <option key={status}>{status}</option>)}</select></label>
        <label className="text-xs font-semibold">Resource<select value={filters.resourceType} onChange={(event) => setFilters((current) => ({ ...current, resourceType: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700"><option value="ALL">All resources</option>{['STORY','CASE','CAMPAIGN'].map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="text-xs font-semibold">From<input type="date" value={filters.from} onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" /></label>
        <label className="text-xs font-semibold">To<input type="date" value={filters.to} onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value, page: 1 }))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-3 dark:border-slate-700" /></label>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D223D]" aria-label="Community comments awaiting or previously reviewed">
        {isPending ? <p role="status" className="p-5 text-sm text-slate-500">Loading comments…</p> :
          isError ? (
            <div role="alert" className="space-y-3 p-5 text-sm">
              <p className="text-rose-700 dark:text-rose-300">{error instanceof Error ? error.message : 'Community comments could not be loaded.'}</p>
              <button type="button" onClick={() => void refetch()} className="min-h-11 underline underline-offset-2">Retry</button>
            </div>
          ) : !comments.length ? <p className="p-5 text-sm text-slate-500">No records are available for the selected filters.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {comments.map((comment) => {
                const isFinal = ['REJECTED', 'REMOVED'].includes(comment.status);
                return (
                  <article key={comment.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">{resourceLabel(comment)} · {comment.status}</p>
                        <p className="mt-1 text-sm font-bold">{comment.isAnonymous ? 'Anonymous supporter' : comment.authorName}</p>
                        <p className="mt-1 break-words text-xs text-slate-500">{comment.authorEmail} · {displayDate(comment.createdAt)}</p>
                      </div>
                    </div>
                    <blockquote className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6 dark:bg-slate-950/50">{comment.commentBody}</blockquote>
                    {comment.moderationNotes && <p className="text-xs text-slate-500"><strong>Previous moderation note:</strong> {comment.moderationNotes}</p>}
                    {!isFinal && (
                      <div className="space-y-3">
                        <label htmlFor={`comment-moderation-notes-${comment.id}`} className="block text-xs font-semibold">Moderation note (required for rejection/removal)</label>
                        <textarea
                          id={`comment-moderation-notes-${comment.id}`}
                          rows={2}
                          maxLength={1000}
                          value={moderationNotes[comment.id] || ''}
                          onChange={(event) => setModerationNotes((current) => ({ ...current, [comment.id]: event.target.value }))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <div className="flex flex-wrap gap-2">
                          {([
                            ['PENDING', 'Return to queue'],
                            ['APPROVED', 'Approve'],
                            ['HIDDEN', 'Hide'],
                            ['REJECTED', 'Reject'],
                            ['REMOVED', 'Remove'],
                          ] as const).map(([decision, label]) => (
                            <button
                              key={decision}
                              type="button"
                              disabled={busyId === comment.id || (['REJECTED', 'REMOVED'].includes(decision) && (moderationNotes[comment.id] || '').trim().length < 8)}
                              onClick={() => void moderate(comment, decision)}
                              className={`inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-bold disabled:opacity-50 ${decision === 'APPROVED' ? 'bg-emerald-700 text-white' : decision === 'REJECTED' || decision === 'REMOVED' ? 'border border-rose-200 text-rose-700 dark:border-rose-900 dark:text-rose-300' : 'border border-slate-300 dark:border-slate-700'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {isFinal && comment.status === 'REJECTED' && <button type="button" disabled={busyId === comment.id} onClick={() => void moderate(comment, 'PENDING')} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-xs font-bold disabled:opacity-50 dark:border-slate-700">Restore to moderation queue</button>}
                  </article>
                );
              })}
            </div>
          )}
          {!isPending && !isError && <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800"><span>{(data?.data?.total || 0).toLocaleString()} comments · Page {filters.page} of {pageCount}</span><div className="flex gap-2"><button type="button" className={buttonClass} disabled={filters.page <= 1 || isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</button><button type="button" className={buttonClass} disabled={filters.page >= pageCount || isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</button></div></footer>}
      </section>
    </div>
  );
}
