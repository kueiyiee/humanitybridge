import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EditorContent, useEditor } from '@tiptap/react';
import { type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Eye,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  Save,
  Send,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { CMS_CONTENT_SECTIONS, CMS_CONTENT_STATUSES, CMS_CONTENT_TYPES, type ApiResponse, type CmsContentStatus, type CmsContentType } from '../../../../../packages/shared/types/index';
import { useAuth } from '../../../contexts/AuthContext';
import { apiRequest } from '../../../services/api';
import { getYouTubeEmbedUrl } from '../../../app/utils/youtube';

type CmsRecord = {
  id: number;
  publicationReference: string | null;
  type: CmsContentType;
  slug: string;
  title: string;
  subtitle: string | null;
  summary: string;
  body: JSONContent;
  category: string | null;
  authorDepartment: string | null;
  location: string | null;
  coverImageUrl: string | null;
  coverAltText: string | null;
  tags: string[];
  attachments: Array<{ url: string; name: string; mimeType: string }>;
  externalUrl: string | null;
  scheduledAt: string | null;
  expiresAt: string | null;
  isFeatured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  status: CmsContentStatus;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  wasEdited: boolean;
  lastEditorName: string | null;
  lastEditedAt: string | null;
};

type CmsListPayload = { items: CmsRecord[]; total: number; page: number; pageSize: number; statusCounts: Record<string, number> };

type PublicationHistoryEntry = {
  id: number;
  action: string;
  details: Record<string, unknown>;
  actorName: string | null;
  actorRole: string | null;
  ipAddress: string | null;
  createdAt: string;
};

type FormValues = {
  type: CmsContentType;
  title: string;
  subtitle: string;
  summary: string;
  category: string;
  authorDepartment: string;
  location: string;
  coverImageUrl: string;
  coverAltText: string;
  tags: string;
  externalUrl: string;
  scheduledAt: string;
  expiresAt: string;
  isFeatured: boolean;
  seoTitle: string;
  seoDescription: string;
};

const EMPTY_BODY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
const INITIAL_FORM: FormValues = {
  type: 'ANNOUNCEMENT',
  title: '',
  subtitle: '',
  summary: '',
  category: '',
  authorDepartment: '',
  location: '',
  coverImageUrl: '',
  coverAltText: '',
  tags: '',
  externalUrl: '',
  scheduledAt: '',
  expiresAt: '',
  isFeatured: false,
  seoTitle: '',
  seoDescription: '',
};

const controlClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 dark:border-white/15 dark:bg-[#181a1c] dark:text-slate-100';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The content request could not be completed.';
}

function toLocalDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatContentTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString('en-GB');
}

function recordToForm(record: CmsRecord): FormValues {
  return {
    type: record.type,
    title: record.title,
    subtitle: record.subtitle || '',
    summary: record.summary,
    category: record.category || '',
    authorDepartment: record.authorDepartment || '',
    location: record.location || '',
    coverImageUrl: record.coverImageUrl || '',
    coverAltText: record.coverAltText || '',
    tags: record.tags.join(', '),
    externalUrl: record.externalUrl || '',
    scheduledAt: toLocalDateTime(record.scheduledAt),
    expiresAt: toLocalDateTime(record.expiresAt),
    isFeatured: record.isFeatured,
    seoTitle: record.seoTitle || '',
    seoDescription: record.seoDescription || '',
  };
}

function RichTextToolbar({ editor }: { editor: ReturnType<typeof useEditor> }) {
  if (!editor || editor.isDestroyed) return null;
  const toggleButton = (label: string, active: boolean, action: () => void, icon: React.ReactNode) => (
    <button
      type="button"
      key={label}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${active ? 'bg-slate-200 text-slate-950 dark:bg-white/15 dark:text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
    >
      {icon}
    </button>
  );
  const setLink = () => {
    const url = window.prompt('Enter an HTTPS link');
    if (!url) return;
    try {
      const parsed = new URL(url);
      if (!['https:', 'http:'].includes(parsed.protocol)) return;
      editor.chain().focus().setLink({ href: parsed.toString() }).run();
    } catch {
      return;
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 p-2 dark:border-white/10">
      <select
        aria-label="Paragraph style"
        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-white/15 dark:bg-[#181a1c] dark:text-white"
        value={editor.isActive('heading', { level: 1 }) ? '1' : editor.isActive('heading', { level: 2 }) ? '2' : 'p'}
        onChange={(event) => {
          const value = event.target.value;
          if (value === 'p') editor.chain().focus().setParagraph().run();
          else editor.chain().focus().toggleHeading({ level: Number(value) as 1 | 2 }).run();
        }}
      >
        <option value="p">Paragraph</option>
        <option value="1">Heading 1</option>
        <option value="2">Heading 2</option>
      </select>
      {toggleButton('Bold', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), <Bold className="h-4 w-4" />)}
      {toggleButton('Italic', editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), <Italic className="h-4 w-4" />)}
      {toggleButton('Underline', editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), <UnderlineIcon className="h-4 w-4" />)}
      {toggleButton('Bulleted list', editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), <List className="h-4 w-4" />)}
      {toggleButton('Numbered list', editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), <ListOrdered className="h-4 w-4" />)}
      {toggleButton('Align left', editor.isActive({ textAlign: 'left' }), () => editor.chain().focus().setTextAlign('left').run(), <AlignLeft className="h-4 w-4" />)}
      {toggleButton('Align center', editor.isActive({ textAlign: 'center' }), () => editor.chain().focus().setTextAlign('center').run(), <AlignCenter className="h-4 w-4" />)}
      {toggleButton('Align right', editor.isActive({ textAlign: 'right' }), () => editor.chain().focus().setTextAlign('right').run(), <AlignRight className="h-4 w-4" />)}
      <label className="inline-flex h-8 items-center gap-1 px-1 text-[11px] text-slate-600 dark:text-slate-300" title="Text colour">
        A <input aria-label="Text colour" className="h-5 w-5 cursor-pointer" type="color" onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} />
      </label>
      <label className="inline-flex h-8 items-center gap-1 px-1 text-[11px] text-slate-600 dark:text-slate-300" title="Highlight">
        <span className="rounded bg-yellow-200 px-1">Hi</span>
        <input aria-label="Highlight colour" className="h-5 w-5 cursor-pointer" type="color" onChange={(event) => editor.chain().focus().setHighlight({ color: event.target.value }).run()} />
      </label>
      <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" aria-label="Insert hyperlink" title="Insert hyperlink" onClick={setLink}><Link2 className="h-4 w-4" /></button>
    </div>
  );
}

export function ContentStudioPanel({
  mode = 'admin',
  embedded = false,
  initialContentTypes,
}: {
  mode?: 'admin' | 'coordinator';
  embedded?: boolean;
  initialContentTypes?: CmsContentType[];
}) {
  const coordinator = mode === 'coordinator';
  const { permissions } = useAuth();
  const queryClient = useQueryClient();
  const basePath = coordinator ? '/coordinator/cms-content' : '/admin/cms-content';
  const listQueryPrefix = coordinator ? 'coordinator-cms-content' : 'admin-cms-content';
  const [listFilters, setListFilters] = useState({
    q: '',
    status: 'ALL',
    type: (initialContentTypes?.length === 1 ? initialContentTypes[0] : 'ALL') as CmsContentType | 'ALL',
    page: 1,
    dateFrom: '',
    dateTo: '',
  });
  const queryKey = [
    listQueryPrefix,
    ...(coordinator ? [] : [listFilters, initialContentTypes?.join(',') || 'ALL_TYPES']),
  ];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<FormValues>({
    ...INITIAL_FORM,
    type: initialContentTypes?.[0] || INITIAL_FORM.type,
  });
  const [body, setBody] = useState<JSONContent>(EMPTY_BODY);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error' | 'info'>('info');
  const [isPublishing, setIsPublishing] = useState(false);
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<PublicationHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const imageInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const canPublish = permissions.includes('admin:news:publish');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: (): Promise<ApiResponse<CmsRecord[] | CmsListPayload>> => {
      if (coordinator) return apiRequest<CmsRecord[] | CmsListPayload>(basePath);
      const query = new URLSearchParams({ page: String(listFilters.page), pageSize: '25' });
      if (listFilters.q) query.set('q', listFilters.q);
      if (listFilters.status !== 'ALL') query.set('status', listFilters.status);
      if (listFilters.dateFrom) query.set('dateFrom', listFilters.dateFrom);
      if (listFilters.dateTo) query.set('dateTo', listFilters.dateTo);
      if (listFilters.type !== 'ALL') query.set('type', listFilters.type);
      else if (initialContentTypes?.length === 1) query.set('type', initialContentTypes[0]);
      else if (initialContentTypes?.length) query.set('types', initialContentTypes.join(','));
      return apiRequest<CmsRecord[] | CmsListPayload>(`${basePath}?${query}`);
    },
  });
  const payload = data?.data;
  const records = Array.isArray(payload) ? payload : payload?.items || [];
  const statusCounts = Array.isArray(payload)
    ? payload.reduce<Record<string, number>>((counts, record) => ({ ...counts, [record.status]: (counts[record.status] || 0) + 1 }), {})
    : payload?.statusCounts || {};
  const totalRecords = Array.isArray(payload) ? records.length : payload?.total || 0;
  const pageCount = Math.max(1, Math.ceil(totalRecords / (Array.isArray(payload) ? 25 : payload?.pageSize || 25)));
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false, underline: false }),
      Link.configure({ openOnClick: false, protocols: ['http', 'https'] }),
      Image.configure({ allowBase64: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
    ],
    content: EMPTY_BODY,
    editorProps: {
      attributes: {
        class: 'min-h-[320px] px-5 py-4 text-sm leading-7 text-slate-800 outline-none dark:text-slate-100 [&_h1]:my-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_img]:my-3 [&_img]:max-h-96 [&_img]:rounded-lg',
      },
    },
  });

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.commands.setContent(body);
  }, [editor, body]);

  const createOrUpdate = useMutation({
    mutationFn: async (submitForReview: boolean) => {
      if (!form.title.trim()) throw new Error('Add a title before saving this publication.');
      if (!editor || editor.isDestroyed) throw new Error('The rich-text editor is not ready.');
      const payload = {
        ...form,
        tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        body: editor.getJSON(),
        ...(coordinator ? { submitForReview } : {}),
      };
      return apiRequest<CmsRecord>(selectedId ? `${basePath}/${selectedId}` : basePath, {
        method: selectedId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (result, submitted) => {
      const reference = result.data?.publicationReference;
      setFeedbackTone('success');
      setFeedback(reference
        ? `${result.message} Reference Number: ${reference}`
        : result.message);
      if (!selectedId && result.data?.id) setSelectedId(result.data.id);
      await queryClient.invalidateQueries({ queryKey: [listQueryPrefix] });
      if (coordinator && submitted) setSelectedId(null);
    },
    onError: (saveError) => { setFeedbackTone('error'); setFeedback(messageOf(saveError)); },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, scheduledAt, notes }: {
      id: number;
      status: CmsContentStatus;
      scheduledAt?: string;
      notes?: string;
    }) => apiRequest(`${basePath}/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, scheduledAt, notes }),
    }),
    onSuccess: async (result) => {
      setFeedbackTone('success');
      setFeedback(result.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [listQueryPrefix] }),
        queryClient.invalidateQueries({ queryKey: ['public-cms-content'] }),
        queryClient.invalidateQueries({ queryKey: ['public-campaigns'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    },
    onError: (statusError) => {
      setFeedbackTone('error');
      setFeedback(messageOf(statusError));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`${basePath}/${id}`, { method: 'DELETE' }),
    onSuccess: async (result) => {
      setFeedbackTone('success');
      setFeedback(result.message);
      if (selectedId) startNew();
      await queryClient.invalidateQueries({ queryKey: [listQueryPrefix] });
    },
    onError: (deleteError) => setFeedback(messageOf(deleteError)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: number) => apiRequest<CmsRecord>(`${basePath}/${id}/duplicate`, { method: 'POST' }),
    onSuccess: async (result) => {
      setFeedbackTone('success');
      setFeedback(result.message);
      await queryClient.invalidateQueries({ queryKey: [listQueryPrefix] });
    },
    onError: (duplicateError) => { setFeedbackTone('error'); setFeedback(messageOf(duplicateError)); },
  });

  async function submitForReview() {
    if (isPublishing) return;
    if (!editor || editor.isDestroyed) {
      setFeedback('The editor is still loading. Please try again in a moment.');
      return;
    }
    if (!form.title.trim()) {
      setFeedback('Add a title before submitting for approval.');
      return;
    }
    if (!editor.getText().trim()) {
      setFeedback('Add the publication text before submitting for approval.');
      return;
    }
    if (!window.confirm(`Submit “${form.title.trim()}” for editorial approval? It will remain private until an authorised reviewer approves and publishes it.`)) return;

    setIsPublishing(true);
    setFeedback('Saving your publication…');
    const payload = {
      ...form,
      title: form.title.trim(),
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
      expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      body: editor.getJSON(),
    };
    let savedRecord: CmsRecord | null = null;
    try {
      const saved = await apiRequest<CmsRecord>(selectedId ? `${basePath}/${selectedId}` : basePath, {
        method: selectedId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      savedRecord = saved.data;
      if (!savedRecord?.id) throw new Error('The draft was saved but its record identifier was not returned. Refresh the queue before trying again.');
      setSelectedId(savedRecord.id);
      setFeedback(`Draft saved (${savedRecord.publicationReference || 'reference pending'}). Submitting for approval…`);

      await apiRequest<{ id: number; status: CmsContentStatus }>(`${basePath}/${savedRecord.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PENDING_REVIEW' }),
      });
      setFeedbackTone('success');
      setFeedback(`Submitted for editorial approval · ${savedRecord.publicationReference || `Record ${savedRecord.id}`}. It will appear publicly only after approval and publication.`);
      await queryClient.invalidateQueries({ queryKey: [listQueryPrefix] });
    } catch (submitError) {
      const reason = messageOf(submitError);
      setFeedbackTone('error');
      setFeedback(savedRecord
        ? `Your draft ${savedRecord.publicationReference || `#${savedRecord.id}`} was saved, but it was not submitted for approval. ${reason} Select the saved item and retry after resolving the issue.`
        : reason);
      await queryClient.invalidateQueries({ queryKey: [listQueryPrefix] });
    } finally {
      setIsPublishing(false);
    }
  }

  function startNew() {
    setSelectedId(null);
    setForm({ ...INITIAL_FORM, type: coordinator ? 'COMMUNITY_UPDATE' : initialContentTypes?.[0] || 'ANNOUNCEMENT' });
    setBody(EMPTY_BODY);
    setCoverPreviewError(false);
    setFeedback('');
  }

  function editRecord(record: CmsRecord) {
    setSelectedId(record.id);
    setForm(recordToForm(record));
    setBody(record.body);
    setCoverPreviewError(false);
    setFeedback('');
  }

  async function uploadImage(file?: File) {
    if (!file || !editor || editor.isDestroyed) return;
    const data = new FormData();
    data.append('file', file);
    data.append('scope', 'PUBLIC_STORY');
    try {
      const result = await apiRequest<{ publicUrl: string }>('/media/upload', { method: 'POST', body: data });
      editor.chain().focus().setImage({ src: result.data.publicUrl, alt: file.name }).run();
      setFeedback('Image uploaded. It becomes publicly available only when referenced by published content.');
    } catch (uploadError) {
      setFeedback(messageOf(uploadError));
    }
    if (imageInput.current) imageInput.current.value = '';
  }

  async function uploadCoverImage(file?: File) {
    if (!file) return;
    const data = new FormData();
    data.append('file', file);
    data.append('scope', 'PUBLIC_STORY');
    try {
      const result = await apiRequest<{ publicUrl: string }>('/media/upload', { method: 'POST', body: data });
      setForm((current) => ({ ...current, coverImageUrl: result.data.publicUrl }));
      setCoverPreviewError(false);
      setFeedback('Cover photo uploaded. Save the publication to persist the image reference.');
    } catch (uploadError) {
      setFeedback(messageOf(uploadError));
    }
    if (coverInput.current) coverInput.current.value = '';
  }

  async function openHistory(record: CmsRecord) {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryEntries([]);
    try {
      const result = await apiRequest<PublicationHistoryEntry[]>(`${basePath}/${record.id}/history`);
      setHistoryEntries(result.data || []);
    } catch (historyError) {
      setFeedback(messageOf(historyError));
    } finally {
      setHistoryLoading(false);
    }
  }

  function transition(record: CmsRecord, status: CmsContentStatus, requiresNotes = false) {
    const notes = reviewNotes[record.id]?.trim() || '';
    if (requiresNotes && notes.length < 8) {
      setFeedbackTone('error');
      setFeedback(`Add at least 8 characters of review notes before this decision. Current length: ${notes.length}/8.`);
      return;
    }
    const actionLabels: Partial<Record<CmsContentStatus, string>> = {
      APPROVED: 'approve', REJECTED: 'reject', PUBLISHED: 'publish', ARCHIVED: 'archive',
    };
    const actionLabel = actionLabels[status];
    if (actionLabel && !window.confirm(`Are you sure you want to ${actionLabel} “${record.title}”? This action will be recorded in the publication history.`)) return;
    const scheduledAt = status === 'SCHEDULED' ? form.scheduledAt : undefined;
    if (status === 'SCHEDULED' && !scheduledAt) {
      setFeedback('Choose a future publication time in the editor before scheduling.');
      return;
    }
    statusMutation.mutate({
      id: record.id,
      status,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      notes,
    });
  }

  const allowedTypes = coordinator
    ? CMS_CONTENT_TYPES.filter((type) => ['COMMUNITY_UPDATE', 'SUCCESS_STORY'].includes(type))
    : initialContentTypes || CMS_CONTENT_TYPES;

  return (
    <div className="space-y-6">
      {!embedded && <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Operations & programme management</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {coordinator ? 'My content submissions' : 'Content Production Studio'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {coordinator ? 'Create a community update or success story and send it for editorial review.' : 'Create, review and publish public-facing content across the organisation.'}
          </p>
        </div>
      </header>}

      {feedback && <div role={feedbackTone === 'error' ? 'alert' : 'status'} aria-live="polite" className={`rounded-lg border px-4 py-3 text-sm ${feedbackTone === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200' : feedbackTone === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200' : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-[#0D223D] dark:text-slate-200'}`}>{feedback}</div>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,.8fr)]">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D]">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{selectedId ? 'Edit publication' : 'Create a publication'}</h2>
              <p className="mt-1 text-xs text-slate-500">Write first. Images and videos are optional.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedId && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">{records.find((record) => record.id === selectedId)?.status || 'Draft'}</span>}
              <button type="button" onClick={startNew} className={buttonClass}><Plus className="h-4 w-4" /> New blank item</button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Content section
              <select className={controlClass} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as CmsContentType })}>
                {allowedTypes.map((type) => <option key={type} value={type}>{CMS_CONTENT_SECTIONS[type].label}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Category
              <input className={controlClass} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} maxLength={120} />
            </label>
          </div>
          <label className="mt-4 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Title
            <input className={controlClass} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={200} required aria-required="true" />
          </label>
          <label className="mt-4 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Subtitle (optional)
            <input className={controlClass} value={form.subtitle} onChange={(event) => setForm({ ...form, subtitle: event.target.value })} maxLength={255} />
          </label>
          <label className="mt-4 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Summary (optional)
            <textarea className={`${controlClass} min-h-20 resize-y`} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} maxLength={2000} />
          </label>

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 dark:border-white/10">
            <RichTextToolbar editor={editor} />
            <EditorContent editor={editor} />
          </div>
          <input ref={imageInput} className="hidden" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void uploadImage(event.target.files?.[0])} />
          <input ref={coverInput} className="hidden" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void uploadCoverImage(event.target.files?.[0])} />
          <section className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-white/10" aria-label="Publication media">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Photo or video (optional)</h3>
                <p className="mt-1 text-xs text-slate-500">Add a cover photo by uploading it or pasting an image URL.</p>
              </div>
              <button type="button" className={buttonClass} onClick={() => coverInput.current?.click()}><ImagePlus className="h-4 w-4" /> Upload photo</button>
            </div>
            <label className="mt-3 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Image URL
              <input
                className={controlClass}
                type="url"
                inputMode="url"
                placeholder="https://example.org/photo.jpg"
                value={form.coverImageUrl}
                onChange={(event) => {
                  setCoverPreviewError(false);
                  setForm({ ...form, coverImageUrl: event.target.value });
                }}
                maxLength={500}
              />
            </label>
            {form.coverImageUrl && (coverPreviewError
              ? <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-300">This image could not be previewed. Check the URL or choose another photo.</p>
              : <img src={form.coverImageUrl} alt={form.coverAltText || 'Selected cover photo'} onError={() => setCoverPreviewError(true)} className="mt-3 max-h-52 w-full rounded-lg object-cover" />)}
            <label className="mt-3 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Image description
              <input className={controlClass} value={form.coverAltText} onChange={(event) => setForm({ ...form, coverAltText: event.target.value })} maxLength={255} placeholder="Briefly describe the photo" />
            </label>
            <label className="mt-3 block space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Video or source URL (optional)
              <input className={controlClass} type="url" inputMode="url" value={form.externalUrl} onChange={(event) => setForm({ ...form, externalUrl: event.target.value })} maxLength={500} placeholder="https://youtube.com/..." />
            </label>
            {form.coverImageUrl && <button type="button" className={`${buttonClass} mt-3 text-rose-600`} onClick={() => setForm((current) => ({ ...current, coverImageUrl: '', coverAltText: '' }))}>Remove photo</button>}
          </section>

          <details className="mt-5 rounded-lg border border-slate-200 p-4 dark:border-white/10">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-200">More options</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Department<input className={controlClass} value={form.authorDepartment} onChange={(event) => setForm({ ...form, authorDepartment: event.target.value })} maxLength={160} /></label>
              <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Location<input className={controlClass} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} maxLength={180} /></label>
              <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Tags (comma separated)<input className={controlClass} value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} /></label>
              <button type="button" className={`${buttonClass} justify-self-start`} onClick={() => imageInput.current?.click()}><ImagePlus className="h-4 w-4" /> Insert image in text</button>
              {!coordinator && (
                <>
                  <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Schedule publication<input className={controlClass} type="datetime-local" value={form.scheduledAt} onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })} /></label>
                  <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Expiry date (optional)<input className={controlClass} type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })} /> Feature this item</label>
                </>
              )}
              <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">SEO title<input className={controlClass} value={form.seoTitle} onChange={(event) => setForm({ ...form, seoTitle: event.target.value })} maxLength={180} /></label>
              <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">SEO description<textarea className={`${controlClass} min-h-16 resize-y`} value={form.seoDescription} onChange={(event) => setForm({ ...form, seoDescription: event.target.value })} maxLength={320} /></label>
            </div>
          </details>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className={buttonClass} disabled={createOrUpdate.isPending || isPublishing} onClick={() => createOrUpdate.mutate(false)}><Save className="h-4 w-4" /> Save Draft</button>
            <button type="button" className={buttonClass} disabled={isPublishing} onClick={() => setPreviewOpen(true)}><Eye className="h-4 w-4" /> Preview</button>
            {!coordinator && <button type="button" aria-busy={isPublishing} className={`${buttonClass} border-slate-800 bg-slate-900 text-white hover:bg-slate-700 dark:border-white/20 dark:bg-white dark:text-slate-900`} disabled={createOrUpdate.isPending || isPublishing} onClick={() => void submitForReview()}>{isPublishing ? 'Submitting…' : <><Send className="h-4 w-4" /> Submit for approval</>}</button>}
            {coordinator && <button type="button" className={`${buttonClass} border-slate-800 bg-slate-900 text-white hover:bg-slate-700 dark:border-white/20 dark:bg-white dark:text-slate-900`} disabled={createOrUpdate.isPending || !form.title.trim()} onClick={() => createOrUpdate.mutate(true)}><Send className="h-4 w-4" /> Submit for review</button>}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D]">
          <div className="mb-4 flex items-center justify-between">
            <div><h2 className="text-lg font-semibold text-slate-900 dark:text-white">Unified publishing queue</h2><p className="mt-1 text-xs text-slate-500">{totalRecords.toLocaleString()} matching item{totalRecords === 1 ? '' : 's'}</p></div>
            <button type="button" title="Refresh content" className={buttonClass} onClick={() => void queryClient.invalidateQueries({ queryKey })}>Refresh</button>
          </div>
          {!coordinator && <>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Search by reference or title<input className={controlClass} value={listFilters.q} onChange={(event) => setListFilters((current) => ({ ...current, q: event.target.value, page: 1 }))} placeholder="HBS-2026-000001 or title" /></label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Content type<select className={controlClass} value={listFilters.type} onChange={(event) => setListFilters((current) => ({ ...current, type: event.target.value as CmsContentType | 'ALL', page: 1 }))}><option value="ALL">All types</option>{allowedTypes.map((type) => <option key={type} value={type}>{CMS_CONTENT_SECTIONS[type].label}</option>)}</select></label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Publication status<select className={controlClass} value={listFilters.status} onChange={(event) => setListFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}><option value="ALL">All statuses</option>{CMS_CONTENT_STATUSES.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Created from<input className={controlClass} type="date" value={listFilters.dateFrom} onChange={(event) => setListFilters((current) => ({ ...current, dateFrom: event.target.value, page: 1 }))} /></label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Created to<input className={controlClass} type="date" value={listFilters.dateTo} onChange={(event) => setListFilters((current) => ({ ...current, dateTo: event.target.value, page: 1 }))} /></label>
            </div>
            <div className="mb-4 grid grid-cols-2 gap-2 xl:grid-cols-4" aria-label="Content status totals">{['PUBLISHED','DRAFT','PENDING_REVIEW','SCHEDULED','ARCHIVED'].map((status) => <button type="button" key={status} onClick={() => setListFilters((current) => ({ ...current, status, page: 1 }))} className="rounded-lg border border-slate-200 p-3 text-left dark:border-white/10"><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">{status.replaceAll('_', ' ')}</span><span className="mt-1 block text-lg font-semibold tabular-nums">{(statusCounts[status] || 0).toLocaleString()}</span></button>)}</div>
          </>}
          {isLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading content…</p> :
            isError ? <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-sm text-rose-600"><p>{messageOf(error)}</p><button type="button" className={buttonClass} onClick={() => void refetch()}>Retry loading publications</button></div> :
              records.length === 0 ? <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500 dark:bg-white/5">No content has been created yet.</p> :
                <ul className="space-y-3">
                  {records.map((record) => {
                    const notesRequired = ['PENDING_REVIEW', 'APPROVED', 'PUBLISHED'].includes(record.status);
                    return (
                      <li key={record.id} className={`rounded-lg border p-3 ${selectedId === record.id ? 'border-slate-500 bg-slate-50 dark:bg-white/5' : 'border-slate-200 dark:border-white/10'}`}>
                        <button type="button" className="block w-full text-left" onClick={() => editRecord(record)}>
                          <span className="flex items-start justify-between gap-2">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{record.title}</span>
                              <span className="mt-1 block text-[11px] text-slate-500">
                                {record.publicationReference && <span className="mr-2 font-semibold tabular-nums">{record.publicationReference}</span>}
                                {CMS_CONTENT_SECTIONS[record.type].label}
                                {formatContentTimestamp(record.createdAt) && ` · Created ${formatContentTimestamp(record.createdAt)}`}
                                {record.authorName && ` by ${record.authorName}`}
                                {formatContentTimestamp(record.updatedAt) && ` · Updated ${formatContentTimestamp(record.updatedAt)}`}
                                {record.publishedAt && formatContentTimestamp(record.publishedAt) && ` · Published ${formatContentTimestamp(record.publishedAt)}`}
                              </span>
                              {record.wasEdited && (
                                <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-800 dark:text-cyan-300">
                                  Edited{record.lastEditorName ? ` by ${record.lastEditorName}` : ''}
                                  {formatContentTimestamp(record.lastEditedAt) && ` · ${formatContentTimestamp(record.lastEditedAt)}`}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">{record.status.replace('_', ' ')}</span>
                          </span>
                        </button>
                        {!coordinator && (
                          <>
                            {notesRequired && (
                              <textarea
                                aria-label={`Review notes for ${record.title}`}
                                className={`${controlClass} mt-3 min-h-16 resize-y text-xs`}
                                placeholder="Decision notes (minimum 8 characters)"
                                value={reviewNotes[record.id] || ''}
                                aria-describedby={`review-notes-help-${record.id}`}
                                onChange={(event) => setReviewNotes({ ...reviewNotes, [record.id]: event.target.value })}
                              />
                            )}
                            {notesRequired && (
                              <p id={`review-notes-help-${record.id}`} className="mt-1 text-[11px] leading-5 text-slate-500">
                                {['PENDING_REVIEW', 'APPROVED'].includes(record.status)
                                  ? 'Review notes are required before approval, rejection or publication.'
                                  : 'A publication decision note is required to hide or republish this item.'}
                                {' '}<span className={((reviewNotes[record.id] || '').trim().length >= 8) ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'font-semibold text-amber-700 dark:text-amber-300'}>
                                  {(reviewNotes[record.id] || '').trim().length}/8 characters
                                </span>
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button type="button" className={buttonClass} onClick={() => editRecord(record)}>View / Edit</button>
                              <button type="button" className={buttonClass} onClick={() => void openHistory(record)}>History</button>
                              <button type="button" className={buttonClass} onClick={() => duplicateMutation.mutate(record.id)} disabled={duplicateMutation.isPending}>Duplicate draft</button>
                              {['APPROVED', 'SCHEDULED', 'PUBLISHED', 'REJECTED'].includes(record.status) && <button type="button" className={buttonClass} onClick={() => {
                                if (window.confirm(`Archive “${record.title}”? It can be restored to draft later.`)) transition(record, 'ARCHIVED');
                              }}>Archive</button>}
                              {record.status === 'ARCHIVED' && <button type="button" className={buttonClass} onClick={() => transition(record, 'DRAFT')}>Restore to draft</button>}
                              {record.status === 'DRAFT' && <button type="button" className={buttonClass} onClick={() => transition(record, 'PENDING_REVIEW')}><Send className="h-3.5 w-3.5" /> Submit review</button>}
                              {record.status === 'PENDING_REVIEW' && canPublish && <>
                                <button type="button" className={buttonClass} disabled={statusMutation.isPending || (reviewNotes[record.id] || '').trim().length < 8} onClick={() => transition(record, 'APPROVED', true)}><Check className="h-3.5 w-3.5" /> Approve</button>
                                <button type="button" className={buttonClass} disabled={statusMutation.isPending || (reviewNotes[record.id] || '').trim().length < 8} onClick={() => transition(record, 'REJECTED', true)}>Reject</button>
                              </>}
                              {['PENDING_REVIEW', 'APPROVED'].includes(record.status) && <button type="button" className={buttonClass} onClick={() => transition(record, 'DRAFT')}>Return to draft</button>}
                              {record.status === 'APPROVED' && canPublish && <>
                                <button type="button" className={buttonClass} disabled={statusMutation.isPending || (reviewNotes[record.id] || '').trim().length < 8} onClick={() => transition(record, 'PUBLISHED', true)}>Publish Now</button>
                                <button type="button" className={buttonClass} onClick={() => transition(record, 'SCHEDULED')}>Schedule</button>
                              </>}
                              {record.status === 'SCHEDULED' && canPublish && <button type="button" className={buttonClass} onClick={() => transition(record, 'PUBLISHED', true)}>Publish Now</button>}
                              {record.status === 'PUBLISHED' && canPublish && <>
                                <a className={buttonClass} href={`/${CMS_CONTENT_SECTIONS[record.type].path}/${record.slug}`} target="_blank" rel="noopener noreferrer">View public page</a>
                                <button type="button" className={buttonClass} onClick={() => transition(record, 'APPROVED', true)}>Hide from public site</button>
                              </>}
                              {['DRAFT', 'REJECTED', 'ARCHIVED'].includes(record.status) && <button type="button" className={`${buttonClass} text-rose-600`} onClick={() => {
                                if (window.confirm(`Delete “${record.title}” from the content workspace?`)) deleteMutation.mutate(record.id);
                              }}>Delete</button>}
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>}
          {!coordinator && !isLoading && !isError && <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4 text-xs dark:border-white/10"><span>Page {listFilters.page} of {pageCount}</span><div className="flex gap-2"><button type="button" className={buttonClass} disabled={listFilters.page <= 1} onClick={() => setListFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</button><button type="button" className={buttonClass} disabled={listFilters.page >= pageCount} onClick={() => setListFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</button></div></div>}
          {!coordinator && <p className="mt-4 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500 dark:border-white/10">Approval and publication actions are available only to accounts with publishing permission. Every decision is recorded in the audit trail.</p>}
        </section>
      </div>
      {historyOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="publication-history-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#0D223D] sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">Accountability record</p><h2 id="publication-history-title" className="mt-2 text-xl font-bold">Publication history</h2></div>
            <button type="button" className={buttonClass} onClick={() => setHistoryOpen(false)}>Close</button>
          </div>
          {historyLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading history…</p> :
            historyEntries.length === 0 ? <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-white/5">No recorded publication activity.</p> :
              <ol className="space-y-3">
                {historyEntries.map((entry) => (
                  <li key={entry.id} className="rounded-lg border border-slate-200 p-4 dark:border-white/10">
                    <div className="flex flex-wrap items-start justify-between gap-2"><strong className="text-sm">{entry.action.replaceAll('_', ' ')}</strong><time className="text-xs text-slate-500" dateTime={entry.createdAt}>{formatContentTimestamp(entry.createdAt)}</time></div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{entry.actorName || 'System'}{entry.actorRole ? ` · ${entry.actorRole}` : ''}</p>
                    {typeof entry.details.snapshot === 'object' && entry.details.snapshot !== null && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs dark:bg-white/5"><strong>{String((entry.details.snapshot as Record<string, unknown>).title || 'Saved version')}</strong><p className="mt-1 line-clamp-3 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{String((entry.details.snapshot as Record<string, unknown>).summary || '')}</p></div>}
                  </li>
                ))}
              </ol>}
        </section>
      </div>}
      {previewOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="cms-content-preview-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#0D223D] sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">Public preview · {CMS_CONTENT_SECTIONS[form.type].label}</p><h2 id="cms-content-preview-title" className="mt-2 text-2xl font-bold">{form.title}</h2></div><button type="button" className={buttonClass} onClick={() => setPreviewOpen(false)}>Close</button></div>
          {form.coverImageUrl && <img src={form.coverImageUrl} alt={form.coverAltText || ''} className="mb-5 max-h-[26rem] w-full rounded-xl object-cover" />}
          {form.summary && <p className="mb-5 text-lg leading-7 text-slate-600 dark:text-slate-300">{form.summary}</p>}
          {form.externalUrl && getYouTubeEmbedUrl(form.externalUrl) && <div className="mb-5 aspect-video overflow-hidden rounded-xl bg-slate-950"><iframe title={`${form.title} video`} src={getYouTubeEmbedUrl(form.externalUrl)!} className="h-full w-full" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" allowFullScreen /></div>}
          {form.externalUrl && getYouTubeEmbedUrl(form.externalUrl) && <a href={form.externalUrl} target="_blank" rel="noopener noreferrer" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-2">Watch on YouTube</a>}
          <div className="whitespace-pre-wrap text-sm leading-7 text-slate-800 dark:text-slate-100">{editor?.getText() || 'Add content to see a preview.'}</div>
          <p className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-white/10">This preview is private and does not publish the draft.</p>
        </section>
      </div>}
    </div>
  );
}
