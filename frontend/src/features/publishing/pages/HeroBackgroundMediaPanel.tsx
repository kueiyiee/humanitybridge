import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ImagePlus, LoaderCircle, Move, Save, Send, Trash2 } from 'lucide-react';
import {
  HERO_BACKGROUND_MAX_ITEMS,
  type HeroBackgroundItemInput,
} from '../../../../../packages/shared/contracts/heroBackground';
import { apiRequest } from '../../../services/api';
import { publicOverviewQueryKey, type PublicOverviewResponse } from '../../../services/publicContent';

interface HeroBackgroundPhoto extends HeroBackgroundItemInput {
  previewUrl: string;
  mimeType: string;
  sizeBytes: number;
  publicationStatus?: string;
}

interface HeroBackgroundCollection {
  id: number;
  publishedAt?: string | null;
  updatedAt?: string;
  items: HeroBackgroundPhoto[];
}

interface HeroBackgroundState {
  maximumActivePhotos: number;
  published: HeroBackgroundCollection | null;
  draft: HeroBackgroundCollection | null;
}

type HomepageHeroPreviewContent = Pick<
  NonNullable<PublicOverviewResponse['siteContent']>['hero'],
  'eyebrow' | 'headline' | 'description' | 'primaryAction' | 'secondaryAction'
>;

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function reorderItems(items: HeroBackgroundPhoto[], from: number, to: number): HeroBackgroundPhoto[] {
  const updated = [...items];
  const [moved] = updated.splice(from, 1);
  if (!moved) return items;
  updated.splice(to, 0, moved);
  return updated.map((item, displayOrder) => ({ ...item, displayOrder }));
}

function HomepageHeroPreview({
  photos,
  hero,
}: {
  photos: HeroBackgroundPhoto[];
  hero: HomepageHeroPreviewContent;
}) {
  const activePhotos = useMemo(() => photos.filter((photo) => photo.isActive), [photos]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    if (activePhotos.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % activePhotos.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [activePhotos]);

  return (
    <div className="relative isolate min-h-64 overflow-hidden rounded-2xl border border-white/15 bg-[#071324] text-white shadow-2xl sm:min-h-80">
      {activePhotos.map((photo, photoIndex) => (
        <img
          key={photo.mediaId}
          src={photo.previewUrl}
          alt=""
          aria-hidden="true"
          className={`hb-hero-preview-image absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ease-in-out ${photoIndex === index ? 'opacity-100' : 'opacity-0'}`}
          style={{ objectPosition: `${photo.focalX}% ${photo.focalY}%` }}
        />
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(4,12,24,.92)_0%,rgba(4,12,24,.72)_52%,rgba(4,12,24,.38)_100%)]" aria-hidden="true" />
      <div className="relative z-10 flex min-h-64 flex-col justify-center p-6 sm:min-h-80 sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">{hero.eyebrow}</p>
        <h3 className="mt-4 max-w-xl font-editorial text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {hero.headline}
        </h3>
        <p className="mt-4 max-w-lg text-sm leading-6 text-slate-200 sm:text-base">
          {hero.description}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <span className="rounded-full bg-cyan-300 px-4 py-2 text-xs font-bold text-[#071324]">{hero.primaryAction.label}</span>
          <span className="rounded-full border border-white/40 bg-white/10 px-4 py-2 text-xs font-semibold text-white">{hero.secondaryAction.label}</span>
        </div>
        {!activePhotos.length && (
          <p className="mt-4 text-xs text-slate-300">No active photos selected; the live homepage keeps its existing background.</p>
        )}
      </div>
      {activePhotos.length > 1 && (
        <p className="absolute bottom-3 right-4 z-10 rounded-full border border-white/20 bg-black/35 px-3 py-1 text-[11px] text-white/85">
          Preview {index + 1} of {activePhotos.length}
        </p>
      )}
    </div>
  );
}

export function HeroBackgroundMediaPanel() {
  const queryClient = useQueryClient();
  const [photos, setPhotos] = useState<HeroBackgroundPhoto[]>([]);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadProgress, setUploadProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const initialized = useRef(false);

  const collectionQuery = useQuery({
    queryKey: ['admin-hero-background-media'],
    queryFn: () => apiRequest<HeroBackgroundState>('/admin/hero-background-media'),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const homepageQuery = useQuery({
    queryKey: publicOverviewQueryKey,
    queryFn: () => apiRequest<PublicOverviewResponse>('/public/overview'),
    staleTime: 30_000,
  });
  const state = collectionQuery.data?.data;
  const publicHero = homepageQuery.data?.data.siteContent?.hero;
  const previewHero: HomepageHeroPreviewContent = publicHero || {
    eyebrow: 'Community-led, accountable support',
    headline: 'Every Story Matters. Every Life Deserves Dignity.',
    description: 'HumanityBridge SS helps communities document verified needs, share their experiences with consent, and connect with responsible, accountable support.',
    primaryAction: { label: 'Explore our stories', path: '/stories' as const },
    secondaryAction: { label: 'Support a community', path: '/cases' as const },
  };
  const maximumActivePhotos = state?.maximumActivePhotos ?? 6;

  useEffect(() => {
    if (!state || initialized.current) return;
    initialized.current = true;
    setPhotos((state.draft?.items ?? state.published?.items ?? []).map((photo, displayOrder) => ({
      ...photo,
      displayOrder,
    })));
  }, [state]);

  const activeCount = photos.filter((photo) => photo.isActive).length;
  const activePhotos = photos.filter((photo) => photo.isActive);
  const currentCollectionIsPublished = Boolean(state?.published && !state.draft);

  const applyCollectionResponse = async (result: { data: HeroBackgroundState }) => {
    const collection = result.data.draft ?? result.data.published;
    setPhotos(collection?.items ?? []);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-hero-background-media'] }),
      queryClient.invalidateQueries({ queryKey: ['site-content-media-library'] }),
      queryClient.invalidateQueries({ queryKey: publicOverviewQueryKey }),
    ]);
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const selected = Array.from(files);
    setMessage('');
    setErrorMessage('');
    let completed = 0;
    const failed: string[] = [];

    for (const [index, file] of selected.entries()) {
      if (photos.length + completed >= HERO_BACKGROUND_MAX_ITEMS) {
        failed.push(`Only ${HERO_BACKGROUND_MAX_ITEMS} photographs can be held in one collection.`);
        break;
      }
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        failed.push(`${file.name}: choose a JPG, PNG, WebP or AVIF image no larger than 5 MB.`);
        continue;
      }

      setUploadProgress(`Uploading ${index + 1} of ${selected.length}: ${file.name}`);
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const defaultAltText = `Homepage photograph: ${baseName || 'community scene'}`.slice(0, 255);
      const form = new FormData();
      form.append('file', file);
      form.append('scope', 'PUBLIC_SITE');
      form.append('purpose', 'HERO_BACKGROUND');
      form.append('altText', defaultAltText);

      try {
        const response = await apiRequest<{ id: number }>('/media/upload', { method: 'POST', body: form });
        setPhotos((current) => {
          const next = [...current, {
            mediaId: response.data.id,
            originalFilename: file.name.slice(0, 255),
            altText: defaultAltText,
            description: '',
            displayOrder: current.length,
            isActive: true,
            focalX: 50,
            focalY: 50,
            previewUrl: `/api/v1/media/site-preview/${response.data.id}`,
            mimeType: file.type,
            sizeBytes: file.size,
          }];
          return next;
        });
        completed += 1;
      } catch (error) {
        failed.push(`${file.name}: ${messageOf(error, 'Upload failed.')}`);
      }
    }

    setUploadProgress('');
    if (failed.length) setErrorMessage(failed.join(' '));
    if (completed) setMessage(`${completed} photograph${completed === 1 ? '' : 's'} uploaded to managed media storage. Review details and save or publish the collection.`);
  };

  const updatePhoto = (mediaId: number, update: Partial<HeroBackgroundPhoto>) => {
    setPhotos((current) => current.map((photo) => photo.mediaId === mediaId ? { ...photo, ...update } : photo));
    setMessage('');
  };

  const removePhoto = (mediaId: number) => {
    setPhotos((current) => current.filter((photo) => photo.mediaId !== mediaId)
      .map((photo, displayOrder) => ({ ...photo, displayOrder })));
  };

  const serialize = () => ({
    items: photos.map((photo, displayOrder) => ({
      mediaId: photo.mediaId,
      originalFilename: photo.originalFilename,
      altText: photo.altText,
      description: photo.description,
      displayOrder,
      isActive: photo.isActive,
      focalX: photo.focalX,
      focalY: photo.focalY,
    })),
  });

  const saveDraft = async () => {
    setBusy(true);
    setMessage('');
    setErrorMessage('');
    try {
      const response = await apiRequest<HeroBackgroundState>('/admin/hero-background-media/draft', {
        method: 'PUT',
        body: JSON.stringify(serialize()),
      });
      setMessage(response.message);
      await applyCollectionResponse(response);
    } catch (error) {
      setErrorMessage(messageOf(error, 'The hero photograph draft could not be saved.'));
    } finally {
      setBusy(false);
    }
  };

  const publishCollection = async () => {
    if (!window.confirm(`Publish this collection with ${activeCount} active photograph${activeCount === 1 ? '' : 's'}?`)) return;
    setBusy(true);
    setMessage('');
    setErrorMessage('');
    try {
      const response = await apiRequest<HeroBackgroundState>('/admin/hero-background-media/publish', {
        method: 'POST',
        body: JSON.stringify(serialize()),
      });
      setMessage(response.message);
      await applyCollectionResponse(response);
    } catch (error) {
      setErrorMessage(messageOf(error, 'The hero photograph collection could not be published.'));
    } finally {
      setBusy(false);
    }
  };

  if (collectionQuery.isPending) {
    return <p role="status" className="py-12 text-center text-sm text-slate-500">Loading homepage hero media…</p>;
  }
  if (collectionQuery.isError || !state) {
    return (
      <div role="alert" className="rounded-xl border border-rose-300 p-5 text-sm text-rose-800 dark:text-rose-200">
        <p>{messageOf(collectionQuery.error, 'Hero background media could not be loaded.')}</p>
        <button type="button" onClick={() => void collectionQuery.refetch()} className="mt-3 rounded-lg border border-current px-3 py-2 font-semibold">Retry</button>
      </div>
    );
  }

  const panelClass = 'rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#0D223D]/90 sm:p-6';

  return (
    <div className="space-y-6">
      <header className={panelClass}>
        <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-800 dark:text-cyan-300">Homepage experience · option 6</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-slate-950 dark:text-white">Hero Background Media</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Manage homepage hero photographs, create cinematic background experiences, and control what visitors see.
            </p>
          </div>
          <span className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${state.published ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>
            {state.published ? 'Published collection live' : 'Using existing homepage background'}
          </span>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Up to {maximumActivePhotos} active photographs · JPG, PNG, WebP or AVIF · 5 MB maximum per image · minimum 640 × 360 px.
        </p>
      </header>

      {message && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-100">{message}</p>}
      {errorMessage && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-100">{errorMessage}</p>}
      {uploadProgress && <p role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />{uploadProgress}</p>}

      <section className={panelClass} aria-labelledby="hero-preview-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="hero-preview-heading" className="font-semibold text-slate-900 dark:text-white">Homepage appearance preview</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Preview preserves the existing homepage heading, description and calls to action.</p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{activeCount} / {maximumActivePhotos} active</span>
        </div>
        <HomepageHeroPreview photos={photos} hero={previewHero} />
      </section>

      <section className={panelClass} aria-labelledby="hero-photos-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="hero-photos-heading" className="font-semibold text-slate-900 dark:text-white">Photograph collection</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Drag to reorder. Inactive photographs are saved but never shown publicly.</p>
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#12365f] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cyan-500 dark:bg-cyan-300 dark:text-[#071324]">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {uploadProgress ? 'Uploading…' : 'Select photographs'}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              disabled={busy || Boolean(uploadProgress) || photos.length >= HERO_BACKGROUND_MAX_ITEMS}
              onChange={(event) => {
                void uploadPhotos(event.target.files);
                event.target.value = '';
              }}
            />
          </label>
        </div>

        {photos.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-5 py-10 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-300">
            No photographs in this collection yet. The homepage will keep its existing background until you publish photographs.
          </div>
        ) : (
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {photos.map((photo, index) => (
              <article
                key={photo.mediaId}
                draggable
                onDragStart={() => setDraggingIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (draggingIndex !== null && draggingIndex !== index) setPhotos((current) => reorderItems(current, draggingIndex, index));
                  setDraggingIndex(null);
                }}
                onDragEnd={() => setDraggingIndex(null)}
                className={`overflow-hidden rounded-xl border bg-white/75 transition-shadow dark:bg-[#071324]/70 ${draggingIndex === index ? 'border-cyan-400 shadow-lg' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <div className="flex gap-3 p-3 sm:p-4">
                  <img
                    src={photo.previewUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-24 w-32 shrink-0 rounded-lg bg-slate-100 object-cover sm:h-32 sm:w-44"
                    style={{ objectPosition: `${photo.focalX}% ${photo.focalY}%` }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{photo.originalFilename}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{photo.mimeType} · {(photo.sizeBytes / 1024 / 1024).toFixed(2)} MB · Position {index + 1}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><Move className="h-3.5 w-3.5" aria-hidden="true" /> Drag to reorder</span>
                      <button type="button" aria-label={`Move ${photo.originalFilename} up`} disabled={index === 0}
                        onClick={() => setPhotos((current) => reorderItems(current, index, index - 1))}
                        className="rounded-md border border-slate-300 p-1.5 disabled:opacity-40 dark:border-slate-700"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" aria-label={`Move ${photo.originalFilename} down`} disabled={index === photos.length - 1}
                        onClick={() => setPhotos((current) => reorderItems(current, index, index + 1))}
                        className="rounded-md border border-slate-300 p-1.5 disabled:opacity-40 dark:border-slate-700"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => removePhoto(photo.mediaId)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40">
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
                <div className="grid gap-3 border-t border-slate-200/80 p-3 dark:border-slate-700 sm:grid-cols-2 sm:p-4">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                    Accessible image description
                    <input value={photo.altText} maxLength={255}
                      onChange={(event) => updatePhoto(photo.mediaId, { altText: event.target.value })}
                      className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal dark:border-slate-700 dark:bg-[#0D223D]" />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                    Internal description
                    <textarea value={photo.description} maxLength={800} rows={2}
                      onChange={(event) => updatePhoto(photo.mediaId, { description: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-slate-700 dark:bg-[#0D223D]" />
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
                    <input type="checkbox" checked={photo.isActive}
                      disabled={!photo.isActive && activeCount >= maximumActivePhotos}
                      onChange={(event) => updatePhoto(photo.mediaId, { isActive: event.target.checked })}
                      className="h-4 w-4 accent-cyan-600" />
                    Active on homepage
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {photo.publicationStatus === 'PUBLISHED' && state.published?.items.some((item) => item.mediaId === photo.mediaId)
                      ? 'Previously published'
                      : 'Draft photograph'}
                  </span>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Horizontal focal point · {photo.focalX}%
                    <input type="range" min="0" max="100" value={photo.focalX}
                      onChange={(event) => updatePhoto(photo.mediaId, { focalX: Number(event.target.value) })}
                      className="mt-2 block w-full accent-cyan-600" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Vertical focal point · {photo.focalY}%
                    <input type="range" min="0" max="100" value={photo.focalY}
                      onChange={(event) => updatePhoto(photo.mediaId, { focalY: Number(event.target.value) })}
                      className="mt-2 block w-full accent-cyan-600" />
                  </label>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className={`${panelClass} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {state.published ? `Live collection · ${state.published.items.filter((photo) => photo.isActive).length} active` : 'No published photo collection'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {currentCollectionIsPublished && state.published?.publishedAt
              ? `Last published ${new Date(state.published.publishedAt).toLocaleString()}`
              : 'Your live collection stays available until a replacement is published.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || Boolean(uploadProgress)}
            onClick={() => void saveDraft()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            Save draft
          </button>
          <button type="button" disabled={busy || Boolean(uploadProgress)}
            onClick={() => void publishCollection()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-600 px-4 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 dark:bg-cyan-400 dark:text-[#071324] dark:hover:bg-cyan-300">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            Save &amp; publish
          </button>
        </div>
      </footer>
    </div>
  );
}
