import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Inbox, Clock3, CheckCircle2, Search, Filter } from 'lucide-react';
import { apiRequest } from '../../../services/api';
import { formatOrganizationTimestamp } from '../../../app/utils/dateTime';
import { COMMUNICATION_CATEGORIES, COMMUNICATION_PRIORITIES, COMMUNICATION_STATUSES } from '../../../../../packages/shared/types/index';

type Communication = {
  id: number;
  type: 'VOLUNTEER' | 'PARTNERSHIP' | 'CONTACT';
  reference: string;
  senderName: string;
  email: string;
  phone: string | null;
  category: string;
  subject: string;
  body: string;
  status: string;
  priority: string;
  assignedAdminId: number | null;
  assignedAdministrator: string | null;
  createdAt: string;
  receivedAt: string;
  readAt: string | null;
  assignedAt: string | null;
  reviewedAt: string | null;
  respondedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  archivedAt: string | null;
  lastUpdatedAt: string;
  details: Record<string, unknown>;
};

const STATUS_OPTIONS = COMMUNICATION_STATUSES;
const CATEGORY_OPTIONS = COMMUNICATION_CATEGORIES;
const PRIORITY_OPTIONS = COMMUNICATION_PRIORITIES;

export function AdminCommunicationCentre() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [selected, setSelected] = useState<Communication | null>(null);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-communications'],
    queryFn: () => apiRequest<{ records: Communication[]; stats: Record<string, number>; staff: Array<{ id: number; displayName: string | null; email: string }> }>(
      '/admin/communications',
    ),
    refetchInterval: 60_000,
  });
  const records = data?.data?.records || [];
  const stats = data?.data?.stats;
  const staff = data?.data?.staff || [];
  const detailQuery = useQuery({
    queryKey: ['admin-communication-detail', selected?.type, selected?.id],
    queryFn: () => apiRequest<{ notes: Array<{ id: number; note: string; createdAt: string }>; events: Array<{ id: number; eventType: string; createdAt: string }> }>(
      `/admin/communications/${selected!.type}/${selected!.id}`,
    ),
    enabled: Boolean(selected),
  });

  const filtered = useMemo(() => records.filter((record) => {
    const haystack = `${record.reference} ${record.senderName} ${record.email} ${record.subject}`.toLowerCase();
    return (!search || haystack.includes(search.toLowerCase()))
      && (category === 'ALL' || record.category === category)
      && (status === 'ALL' || record.status === status);
  }), [records, search, category, status]);

  const updateRecord = async (nextStatus: string, priority?: string, assignedAdminId?: number | null) => {
    if (!selected) return;
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/communications/${selected.type}/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, priority: priority || selected.priority, assignedAdminId: assignedAdminId ?? selected.assignedAdminId }),
      });
      setFeedback(response.message);
      setSelected({ ...selected, status: nextStatus, priority: priority || selected.priority, assignedAdminId: assignedAdminId ?? selected.assignedAdminId });
      await qc.invalidateQueries({ queryKey: ['admin-communications'] });
      await detailQuery.refetch();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Communication could not be updated.');
    }
  };

  const addNote = async () => {
    if (!selected || note.trim().length < 3) return;
    setFeedback(null);
    try {
      await apiRequest(`/admin/communications/${selected.type}/${selected.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: note.trim() }),
      });
      setNote('');
      setFeedback('Internal note added.');
      await detailQuery.refetch();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Internal note could not be added.');
    }
  };

  const openRecord = async (record: Communication) => {
    setSelected(record);
    if (record.status === 'NEW' || record.status === 'UNREAD') {
      try {
        await apiRequest(`/admin/communications/${record.type}/${record.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'READ', priority: record.priority, assignedAdminId: record.assignedAdminId }),
        });
        setSelected({ ...record, status: 'READ', readAt: new Date().toISOString() });
        await qc.invalidateQueries({ queryKey: ['admin-communications'] });
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : 'Message could not be marked as read.');
      }
    }
  };

  const cards = [
    { label: 'Total messages', value: stats?.total || 0, icon: <Mail className="h-4 w-4" /> },
    { label: 'Unread', value: stats?.unread || 0, icon: <Inbox className="h-4 w-4" /> },
    { label: 'New today', value: stats?.newToday || 0, icon: <Clock3 className="h-4 w-4" /> },
    { label: 'Resolved', value: stats?.resolved || 0, icon: <CheckCircle2 className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#16865D]">Operations & programme management</p>
        <h2 className="mt-1 font-editorial text-2xl font-semibold">Communication & Correspondence</h2>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D]">
            <div className="flex items-center justify-between text-slate-500"><span className="text-xs">{card.label}</span>{card.icon}</div>
            <p className="mt-2 text-2xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>
      {feedback && <p role="status" className="text-sm font-medium text-[#16865D]">{feedback}</p>}
      {isError && <p role="alert" className="text-sm text-rose-600">Communication records could not be loaded. <button className="underline" onClick={() => refetch()}>Retry</button></p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,.75fr)]">
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D223D]">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input aria-label="Search communications" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, sender or subject"
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-[#071324]" />
            </label>
            <select aria-label="Category filter" value={category} onChange={(event) => setCategory(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#071324]">
              <option value="ALL">All categories</option>
              {CATEGORY_OPTIONS.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ').toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())}</option>)}
            </select>
            <select aria-label="Status filter" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#071324]">
              <option value="ALL">All statuses</option>
              {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
          {isLoading ? <p className="p-6 text-sm text-slate-500">Loading correspondence…</p> : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500"><Filter className="mx-auto mb-2 h-5 w-5" />No messages match these filters.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((record) => (
                <button key={`${record.type}-${record.id}`} type="button" onClick={() => void openRecord(record)}
                  className={`w-full px-4 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-900/40 ${selected?.id === record.id && selected.type === record.type ? 'bg-sky-50/60 dark:bg-sky-950/20' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">{record.reference}</p>
                      <p className="mt-1 truncate text-sm font-semibold">{record.senderName} · {record.subject}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{record.email}{record.phone ? ` · ${record.phone}` : ''}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block text-xs font-semibold">{record.status.replaceAll('_', ' ')}</span>
                      <time className="mt-1 block text-[11px] text-slate-500" dateTime={record.createdAt}>{formatOrganizationTimestamp(record.createdAt)}</time>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D]">
          {!selected ? (
            <div className="py-16 text-center text-sm text-slate-500">Select a communication to inspect it.</div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">{selected.reference}</p>
                <h3 className="mt-1 text-lg font-semibold">{selected.subject}</h3>
                <p className="mt-1 text-xs text-slate-500">{selected.senderName} · {selected.email}{selected.phone ? ` · ${selected.phone}` : ''}</p>
              </div>
              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6 dark:bg-[#071324]">{selected.body}</p>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div><dt className="text-slate-500">Received</dt><dd className="mt-1">{formatOrganizationTimestamp(selected.receivedAt)}</dd></div>
                <div><dt className="text-slate-500">Last updated</dt><dd className="mt-1">{formatOrganizationTimestamp(selected.lastUpdatedAt)}</dd></div>
                <div><dt className="text-slate-500">Read</dt><dd className="mt-1">{formatOrganizationTimestamp(selected.readAt)}</dd></div>
                <div><dt className="text-slate-500">Assigned</dt><dd className="mt-1">{selected.assignedAdministrator || 'Unassigned'}</dd></div>
              </dl>
              <div className="grid grid-cols-2 gap-2">
                <select value={selected.status} onChange={(event) => void updateRecord(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#071324]" aria-label="Communication status">
                  {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
                </select>
                <select value={selected.priority} onChange={(event) => void updateRecord(selected.status, event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#071324]" aria-label="Priority">
                  {PRIORITY_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <select value={selected.assignedAdminId ? String(selected.assignedAdminId) : ''} onChange={(event) => void updateRecord(selected.status, selected.priority, event.target.value ? Number(event.target.value) : null)}
                  className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#071324]" aria-label="Assigned administrator">
                  <option value="">Unassigned</option>
                  {staff.map((person) => <option key={person.id} value={person.id}>{person.displayName || person.email}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Confidential internal note</label>
                <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#071324]" />
                <button type="button" onClick={() => void addNote()} disabled={note.trim().length < 3} className="mt-2 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#00BCEB] dark:text-[#071324]">Add private note</button>
              </div>
              <details className="text-xs">
                <summary className="cursor-pointer font-semibold">Activity timeline</summary>
                <ul className="mt-2 space-y-2 text-slate-500">
                  {(detailQuery.data?.data?.events || []).map((event) => <li key={event.id}>{event.eventType.replaceAll('_', ' ')} · {formatOrganizationTimestamp(event.createdAt)}</li>)}
                  {(detailQuery.data?.data?.events || []).length === 0 && <li>No activity events recorded.</li>}
                </ul>
              </details>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
