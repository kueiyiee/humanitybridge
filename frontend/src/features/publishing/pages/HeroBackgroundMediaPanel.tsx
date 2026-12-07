import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CheckCircle2, ImagePlus, Save, Trash2, UploadCloud } from 'lucide-react';
import {
  DEFAULT_PUBLIC_SITE_CONTENT,
  type PublicSiteContent,
} from '../../../../../packages/shared/contracts/siteContent';
import { apiRequest } from '../../../services/api';
import { publicOverviewQueryKey } from '../../../services/publicContent';

interface SiteContentRecord {
  content: PublicSiteContent;
  isSaved: boolean;
}
interface UploadedMedia {
  id: number;
  safeFilename: string;
  mimeType: string;
  sizeBytes: number;
  altText: string | null;
  storageScope: string;
}

const fieldClass = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/15 dark:border-slate-700 dark:bg-[#071324] dark:text-white';

export function HeroBackgroundMediaPanel() {
  const qc = useQueryClient();
  const [form, setForm] = useState<PublicSiteContent>(DEFAULT_PUBLIC_SITE_CONTENT);
  const [altText, setAltText] = useState('HumanityBridge SS community background photograph');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const contentQuery = useQuery({
    queryKey: ['admin-site-content'],
    queryFn: () => apiRequest<SiteContentRecord>('/admin/site-content'),
  });
  const libraryQuery = useQuery({
    queryKey: ['site-content-media-library'],
    queryFn: () => apiRequest<UploadedMedia[]>('/media/library'),
  });

  useEffect(() => {
    if (contentQuery.data?.data.content) setForm(contentQuery.data.data.content);
  }, [contentQuery.data]);

  const selectedIds = form.hero.backgroundMediaIds || [];
  const library = libraryQuery.data?.data || [];
  const selectedMedia = useMemo(
    () => selectedIds.map((id) => library.find((item) => item.id === id)).filter((item): item is UploadedMedia => Boolean(item)),
    [library, selectedIds],
  );

  const saveMutation = useMutation({
    mutationFn: () => apiRequest('/admin/site-content', {
      method: 'PUT',
      body: JSON.stringify(form),
    }),
    onSuccess: async (result) => {
      setFeedback({ type: 'success', text: result.message || 'Homepage hero background published.' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-site-content'] }),
        qc.invalidateQueries({ queryKey: ['site-content-media-library'] }),
        qc.invalidateQueries({ queryKey: publicOverviewQueryKey }),
      ]);
    },
    onError: (error) => setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'The hero configuration could not be saved.' }),
  });

  const uploadFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (altText.trim().length < 10) {
      setFeedback({ type: 'error', text: 'Enter meaningful alternative text of at least 10 characters before uploading.' });
      return;
    }
    if (selectedIds.length + files.length > 20) {
      setFeedback({ type: 'error', text: 'A maximum of twenty background photographs can be selected.' });
      return;
    }
    setUploading(true);
    setFeedback(null);
    const uploadedIds: number[] = [];
    try {
      for (let offset = 0; offset < files.length; offset += 3) {
        const batch = files.slice(offset, offset + 3);
        const results = await Promise.allSettled(batch.map(async (file) => {
          const body = new FormData();
          body.append('file', file);
          body.append('scope', 'PUBLIC_SITE');
          body.append('altText', altText.trim());
          const response = await apiRequest<{ id: number }>('/media/upload', { method: 'POST', body });
          return response.data.id;
        }));
        for (const result of results) {
          if (result.status === 'fulfilled') uploadedIds.push(result.value);
          else throw result.reason;
        }
      }
      setForm((current) => ({
        ...current,
        hero: { ...current.hero, backgroundMediaIds: [...(current.hero.backgroundMediaIds || []), ...uploadedIds] },
      }));
      setFeedback({
        type: 'success',
        text: `${uploadedIds.length} photograph${uploadedIds.length === 1 ? '' : 's'} uploaded securely. Save and publish to make the selection visible on the homepage.`,
      });
      await qc.invalidateQueries({ queryKey: ['site-content-media-library'] });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: `${uploadedIds.length} of ${files.length} photographs uploaded. ${error instanceof Error ? error.message : 'The remaining uploads failed.'} The successful uploads remain safely in the media library.`,
      });
      await qc.invalidateQueries({ queryKey: ['site-content-media-library'] });
    } finally {
      setUploading(false);
    }
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const next = [...selectedIds];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setForm((current) => ({ ...current, hero: { ...current.hero, backgroundMediaIds: next } }));
  };

  const removeImage = (id: number) => {
    setForm((current) => ({
      ...current,
      hero: { ...current.hero, backgroundMediaIds: (current.hero.backgroundMediaIds || []).filter((item) => item !== id) },
    }));
  };

  if (contentQuery.isPending) return <p role="status" className="py-12 text-center text-sm text-slate-500">Loading hero media settings…</p>;
  if (contentQuery.isError) return (
    <div role="alert" className="rounded-2xl border border-rose-300 p-5 text-sm text-rose-700 dark:text-rose-300">
      <p>{contentQuery.error instanceof Error ? contentQuery.error.message : 'Hero media settings could not be loaded.'}</p>
      <button type="button" onClick={() => void contentQuery.refetch()} className="mt-3 rounded-lg border border-current px-3 py-2 font-semibold">Retry</button>
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-700 dark:text-cyan-300">Homepage appearance</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">Hero Background Media</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Upload up to twenty photographs. They are stored in the managed media library and their ordered selection is saved in the platform database. The public hero uses a slow cinematic crossfade with a dark readability overlay.
        </p>
      </header>

      {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${feedback.type === 'error' ? 'border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-200' : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'}`}>{feedback.text}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-semibold text-slate-900 dark:text-white">Background collection</h3><p className="mt-1 text-xs text-slate-500">{selectedIds.length} of 20 selected · order determines the rotation sequence</p></div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200"><CheckCircle2 className="h-3.5 w-3.5" /> Database-backed</span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {selectedMedia.map((image, index) => (
            <article key={image.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-[#071324]">
              <img src={`/api/v1/media/site-preview/${image.id}`} alt={image.altText || 'Selected homepage background'} className="h-40 w-full object-cover" loading="lazy" />
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">Photograph {index + 1}</p><p className="mt-1 text-[10px] text-slate-500">{(image.sizeBytes / 1024 / 1024).toFixed(2)} MB</p></div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" title="Move up" aria-label={`Move photograph ${index + 1} up`} disabled={index === 0} onClick={() => moveImage(index, -1)} className="rounded-lg border border-slate-300 p-2 disabled:opacity-30 dark:border-slate-600"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" title="Move down" aria-label={`Move photograph ${index + 1} down`} disabled={index === selectedMedia.length - 1} onClick={() => moveImage(index, 1)} className="rounded-lg border border-slate-300 p-2 disabled:opacity-30 dark:border-slate-600"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button type="button" title="Remove from hero" aria-label={`Remove photograph ${index + 1} from hero`} onClick={() => removeImage(image.id)} className="rounded-lg border border-rose-200 p-2 text-rose-600 dark:border-rose-900"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </article>
          ))}
          {selectedMedia.length === 0 && <div className="col-span-full rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700"><ImagePlus className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-800 dark:text-white">No background photographs selected</p><p className="mt-1 text-xs text-slate-500">The existing homepage background remains in place until you publish a selection.</p></div>}
        </div>

        <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 dark:border-slate-700 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Image description for accessibility<input className={fieldClass} value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={240} placeholder="Describe the community photograph" /></label>
          <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 dark:bg-cyan-300 dark:text-slate-950">
            <UploadCloud className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload photographs'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple disabled={uploading || selectedIds.length >= 20} onChange={(event) => void uploadFiles(event)} className="sr-only" />
          </label>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">JPG, PNG, WebP or AVIF · up to 5 MB per image · twenty images maximum. Up to three files upload concurrently. Uploading does not publish; you control when the selection becomes public.</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200/70 bg-cyan-50/60 p-4 dark:border-cyan-900/60 dark:bg-cyan-950/20">
        <div><p className="text-sm font-semibold text-slate-900 dark:text-white">Publish homepage background</p><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Your selection and its order are saved to the existing website settings record.</p></div>
        <button type="button" disabled={saveMutation.isPending || uploading} onClick={() => saveMutation.mutate()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50"><Save className="h-4 w-4" />{saveMutation.isPending ? 'Publishing…' : 'Save & Publish'}</button>
      </div>
    </div>
  );
}
