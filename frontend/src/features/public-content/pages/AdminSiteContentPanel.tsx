import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import {
  DEFAULT_PUBLIC_SITE_CONTENT,
  PUBLIC_SITE_ACTION_PATHS,
  type PublicSiteContent,
} from '../../../../../packages/shared/contracts/siteContent';
import { apiRequest } from '../../../services/api';
import { publicOverviewQueryKey } from '../../../services/publicContent';

interface SiteContentRecord {
  content: PublicSiteContent;
  updatedAt: string | null;
  isSaved: boolean;
}

interface SiteImage {
  id: number;
  altText: string | null;
  mimeType: string;
  sizeBytes: number;
  usageCount: number;
  usedInPublishedContent: boolean;
  usedInSite: boolean;
  stories: Array<{ id: number; title: string; status: string }>;
  campaigns: Array<{ id: number; title: string; status: string }>;
  content: Array<{ id: number; title: string; status: string }>;
}

function Field({
  label,
  value,
  onChange,
  maxLength,
  multiline = false,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  multiline?: boolean;
  type?: string;
}) {
  const className = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-[#071324]';
  return (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
      {label}
      {multiline ? (
        <textarea value={value} onChange={(event) => onChange(event.target.value)} maxLength={maxLength}
          rows={3} className={className} />
      ) : (
        <input type={type} value={value} onChange={(event) => onChange(event.target.value)}
          maxLength={maxLength} className={className} />
      )}
    </label>
  );
}

function ActionFields({
  title,
  action,
  onChange,
}: {
  title: string;
  action: PublicSiteContent['hero']['primaryAction'];
  onChange: (action: PublicSiteContent['hero']['primaryAction']) => void;
}) {
  return (
    <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</legend>
      <Field label="Button label" value={action.label} maxLength={80}
        onChange={(label) => onChange({ ...action, label })} />
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
        Destination
        <select value={action.path} onChange={(event) => onChange({
          ...action,
          path: event.target.value as PublicSiteContent['hero']['primaryAction']['path'],
        })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-[#071324]">
          {PUBLIC_SITE_ACTION_PATHS.map((path) => <option key={path} value={path}>{path}</option>)}
        </select>
      </label>
    </fieldset>
  );
}

export function AdminSiteContentPanel() {
  const qc = useQueryClient();
  const [form, setForm] = useState<PublicSiteContent>(DEFAULT_PUBLIC_SITE_CONTENT);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const contentQuery = useQuery({
    queryKey: ['admin-site-content'],
    queryFn: () => apiRequest<SiteContentRecord>('/admin/site-content'),
  });
  const mediaQuery = useQuery({
    queryKey: ['site-content-media-library'],
    queryFn: () => apiRequest<SiteImage[]>('/media/library'),
  });

  useEffect(() => {
    if (contentQuery.data?.data.content) setForm(contentQuery.data.data.content);
  }, [contentQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => apiRequest('/admin/site-content', {
      method: 'PUT',
      body: JSON.stringify(form),
    }),
    onSuccess: async (result) => {
      setMessage(result.message);
      setErrorMessage(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-site-content'] }),
        qc.invalidateQueries({ queryKey: ['site-content-media-library'] }),
        qc.invalidateQueries({ queryKey: publicOverviewQueryKey }),
      ]);
    },
    onError: (error) => {
      setErrorMessage(error instanceof Error ? error.message : 'Website content could not be saved.');
    },
  });

  const updateSection = <K extends keyof PublicSiteContent>(key: K, value: PublicSiteContent[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const uploadHeroImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (form.hero.imageAltText.trim().length < 10) {
      setErrorMessage('Add a meaningful image description of at least 10 characters before uploading.');
      return;
    }
    const body = new FormData();
    body.append('file', file);
    body.append('scope', 'PUBLIC_SITE');
    body.append('altText', form.hero.imageAltText.trim());
    setUploading(true);
    setErrorMessage(null);
    try {
      const response = await apiRequest<{ id: number }>('/media/upload', { method: 'POST', body });
      setForm((current) => ({ ...current, hero: { ...current.hero, imageMediaId: response.data.id } }));
      setMessage('Image uploaded to the managed website media library. Save the page to publish it.');
      await qc.invalidateQueries({ queryKey: ['site-content-media-library'] });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Website image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const deleteUnusedImage = async (image: SiteImage) => {
    if (image.usageCount > 0) return;
    if (!window.confirm('Delete this unused website image from managed storage?')) return;
    setErrorMessage(null);
    try {
      await apiRequest(`/media/library/${image.id}`, { method: 'DELETE' });
      setMessage('Unused image removed from managed storage.');
      setForm((current) => current.hero.imageMediaId === image.id
        ? { ...current, hero: { ...current.hero, imageMediaId: null, imageAltText: '' } }
        : current);
      await qc.invalidateQueries({ queryKey: ['site-content-media-library'] });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Image could not be deleted.');
    }
  };

  if (contentQuery.isPending) {
    return <p role="status" className="py-12 text-center text-sm text-slate-500">Loading website content…</p>;
  }
  if (contentQuery.isError) {
    return (
      <div role="alert" className="rounded-xl border border-rose-300 p-5 text-sm text-rose-700 dark:text-rose-300">
        <p>{contentQuery.error instanceof Error ? contentQuery.error.message : 'Website content could not be loaded.'}</p>
        <button type="button" onClick={() => void contentQuery.refetch()} className="mt-3 rounded-lg border border-current px-3 py-2 text-xs font-semibold">Retry</button>
      </div>
    );
  }

  const selectedImage = (mediaQuery.data?.data || []).find((image) => image.id === form.hero.imageMediaId);
  const panelClass = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D] sm:p-6';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Public website</p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold">Website Governance</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
            Changes are saved to the platform database and served through the public API. Only published campaigns,
            consent-cleared stories, verified cases, and verified impact records populate their respective sections.
          </p>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold dark:border-slate-700">
          View website <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </header>

      {message && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{message}</p>}
      {errorMessage && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">{errorMessage}</p>}
      {!contentQuery.data?.data.isSaved && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          No saved homepage configuration exists yet. Review the starter copy and save it to publish the managed version.
        </p>
      )}

      <section className={panelClass}>
        <h3 className="font-editorial text-lg font-semibold">Homepage hero</h3>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Field label="Eyebrow" value={form.hero.eyebrow} maxLength={90} onChange={(eyebrow) => updateSection('hero', { ...form.hero, eyebrow })} />
          <Field label="Headline" value={form.hero.headline} maxLength={180} onChange={(headline) => updateSection('hero', { ...form.hero, headline })} />
          <div className="lg:col-span-2">
            <Field label="Supporting description" value={form.hero.description} maxLength={600} multiline onChange={(description) => updateSection('hero', { ...form.hero, description })} />
          </div>
          <ActionFields title="Primary action" action={form.hero.primaryAction}
            onChange={(primaryAction) => updateSection('hero', { ...form.hero, primaryAction })} />
          <ActionFields title="Secondary action" action={form.hero.secondaryAction}
            onChange={(secondaryAction) => updateSection('hero', { ...form.hero, secondaryAction })} />
          <Field label="Image alternative text" value={form.hero.imageAltText} maxLength={255}
            onChange={(imageAltText) => updateSection('hero', { ...form.hero, imageAltText })} />
          <Field label="Image caption" value={form.hero.imageCaption} maxLength={240}
            onChange={(imageCaption) => updateSection('hero', { ...form.hero, imageCaption })} />
          <Field label="Image badge" value={form.hero.imageBadge} maxLength={100}
            onChange={(imageBadge) => updateSection('hero', { ...form.hero, imageBadge })} />
          <Field label="Trust statements (comma separated)" value={form.hero.proofPoints.join(', ')} maxLength={320}
            onChange={(value) => updateSection('hero', {
              ...form.hero,
              proofPoints: value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 4),
            })} />
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="space-y-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-slate-950">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {uploading ? 'Uploading…' : 'Upload managed image'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only"
                disabled={uploading} onChange={(event) => void uploadHeroImage(event)} />
            </label>
            <p className="text-xs leading-5 text-slate-500">JPG, PNG, WebP or AVIF; maximum upload size is 5 MB. No unrelated stock image is used when this is empty.</p>
            {form.hero.imageMediaId !== null && (
              <button type="button" onClick={() => updateSection('hero', { ...form.hero, imageMediaId: null, imageAltText: '' })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700">
                Remove selected image
              </button>
            )}
          </div>
          {selectedImage ? (
            <figure className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <img src={`/api/v1/media/site-preview/${selectedImage.id}`} alt={form.hero.imageAltText}
                className="aspect-[16/9] w-full bg-slate-100 object-cover dark:bg-slate-900" />
              <figcaption className="p-3 text-xs text-slate-600 dark:text-slate-300">
                Selected managed image · {Math.ceil(selectedImage.sizeBytes / 1024)} KB
              </figcaption>
            </figure>
          ) : (
            <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40">
              No approved homepage image selected
            </div>
          )}
        </div>
        <div className="mt-6">
          <h4 className="text-sm font-semibold">Managed website images</h4>
          {mediaQuery.isError && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">The media library could not be loaded. Retry by reloading this panel.</p>}
          {(mediaQuery.data?.data || []).filter((image) => image.mimeType.startsWith('image/')).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No website images are available yet.</p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {(mediaQuery.data?.data || []).filter((image) => image.mimeType.startsWith('image/')).map((image) => (
                <article key={image.id} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                  <button type="button" onClick={() => updateSection('hero', {
                    ...form.hero,
                    imageMediaId: image.id,
                    imageAltText: image.altText || form.hero.imageAltText,
                  })} className="block w-full text-left">
                    <img src={`/api/v1/media/site-preview/${image.id}`} alt={image.altText || ''}
                      className="aspect-[16/10] w-full bg-slate-100 object-cover dark:bg-slate-900" />
                    <span className="block p-2 text-xs">{image.altText || 'Alternative description needed'}</span>
                  </button>
                  <div className="flex items-center justify-between border-t border-slate-200 px-2 py-1.5 text-[11px] dark:border-slate-700">
                    <span>{image.usageCount} reference{image.usageCount === 1 ? '' : 's'}</span>
                    <button type="button" disabled={image.usageCount > 0} onClick={() => void deleteUnusedImage(image)}
                      title={image.usageCount > 0 ? 'Replace or remove references before deletion' : 'Delete unused image'}
                      className="inline-flex items-center gap-1 text-rose-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </div>
                  {image.usageCount > 0 && (
                    <p className="px-2 pb-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                      Used by {[...(image.usedInSite ? ['Homepage hero'] : []),
                        ...image.content.map((item) => item.title),
                        ...image.campaigns.map((item) => item.title),
                        ...image.stories.map((item) => item.title)]
                        .slice(0, 3)
                        .join(', ') || 'published or saved content'}. Save after removing or replacing these references before deleting.
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {([
        ['impactOverview', 'Impact overview'],
        ['campaigns', 'Featured campaigns'],
        ['stories', 'Community stories'],
        ['cases', 'People in Need'],
        ['updates', 'Latest updates'],
      ] as const).map(([key, title]) => {
        const section = form[key];
        return (
          <section key={key} className={panelClass}>
            <h3 className="font-editorial text-lg font-semibold">{title} section</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow" value={section.eyebrow} maxLength={90}
                onChange={(eyebrow) => updateSection(key, { ...section, eyebrow })} />
              <Field label="Heading" value={section.heading} maxLength={180}
                onChange={(heading) => updateSection(key, { ...section, heading })} />
              {'description' in section && (
                <div className="sm:col-span-2">
                  <Field label="Supporting description" value={section.description} maxLength={600} multiline
                    onChange={(description) => updateSection(key, { ...section, description })} />
                </div>
              )}
              <div className="sm:col-span-2">
                <ActionFields title="Section link" action={section.action}
                  onChange={(action) => updateSection(key, { ...section, action })} />
              </div>
            </div>
          </section>
        );
      })}

      <section className={panelClass}>
        <h3 className="font-editorial text-lg font-semibold">Accountability and safeguarding</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Eyebrow" value={form.accountability.eyebrow} maxLength={90}
            onChange={(eyebrow) => updateSection('accountability', { ...form.accountability, eyebrow })} />
          <Field label="Heading" value={form.accountability.heading} maxLength={180}
            onChange={(heading) => updateSection('accountability', { ...form.accountability, heading })} />
          <div className="sm:col-span-2">
            <Field label="Description" value={form.accountability.description} maxLength={600} multiline
              onChange={(description) => updateSection('accountability', { ...form.accountability, description })} />
          </div>
          <ActionFields title="Impact link" action={form.accountability.impactAction}
            onChange={(impactAction) => updateSection('accountability', { ...form.accountability, impactAction })} />
          <ActionFields title="Safeguarding link" action={form.accountability.safeguardingAction}
            onChange={(safeguardingAction) => updateSection('accountability', { ...form.accountability, safeguardingAction })} />
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {form.accountability.principles.map((principle, index) => (
            <div key={index} className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <Field label={`Principle ${index + 1}`} value={principle.title} maxLength={100}
                onChange={(title) => updateSection('accountability', {
                  ...form.accountability,
                  principles: form.accountability.principles.map((item, itemIndex) => itemIndex === index ? { ...item, title } : item),
                })} />
              <div className="mt-3">
                <Field label="Description" value={principle.description} maxLength={240} multiline
                  onChange={(description) => updateSection('accountability', {
                    ...form.accountability,
                    principles: form.accountability.principles.map((item, itemIndex) => itemIndex === index ? { ...item, description } : item),
                  })} />
              </div>
              {form.accountability.principles.length > 1 && (
                <button type="button" onClick={() => updateSection('accountability', {
                  ...form.accountability,
                  principles: form.accountability.principles.filter((_, itemIndex) => itemIndex !== index),
                })} className="mt-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Remove principle
                </button>
              )}
            </div>
          ))}
        </div>
        {form.accountability.principles.length < 6 && (
          <button type="button" onClick={() => updateSection('accountability', {
            ...form.accountability,
            principles: [...form.accountability.principles, { title: '', description: '' }],
          })} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-700 dark:text-sky-300">
            <Plus className="h-4 w-4" aria-hidden="true" /> Add principle
          </button>
        )}
      </section>

      {([
        ['purpose', 'Purpose'],
        ['participation', 'Get involved'],
      ] as const).map(([key, title]) => {
        const section = form[key];
        return (
          <section key={key} className={panelClass}>
            <h3 className="font-editorial text-lg font-semibold">{title} section</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow" value={section.eyebrow} maxLength={90}
                onChange={(eyebrow) => updateSection(key, { ...section, eyebrow })} />
              <Field label="Heading" value={section.heading} maxLength={180}
                onChange={(heading) => updateSection(key, { ...section, heading })} />
              <div className="sm:col-span-2">
                <Field label="Description" value={section.description} maxLength={600} multiline
                  onChange={(description) => updateSection(key, { ...section, description })} />
              </div>
              {'action' in section
                ? <div className="sm:col-span-2"><ActionFields title="Section link" action={section.action}
                  onChange={(action) => updateSection(key, { ...section, action })} /></div>
                : <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                  <ActionFields title="Primary action" action={section.primaryAction}
                    onChange={(primaryAction) => updateSection(key, { ...section, primaryAction })} />
                  <ActionFields title="Secondary action" action={section.secondaryAction}
                    onChange={(secondaryAction) => updateSection(key, { ...section, secondaryAction })} />
                </div>}
            </div>
          </section>
        );
      })}

      <section className={panelClass}>
        <h3 className="font-editorial text-lg font-semibold">Footer and public contact details</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Organisation summary" value={form.footer.description} maxLength={400} multiline
              onChange={(description) => updateSection('footer', { ...form.footer, description })} />
          </div>
          <Field label="Office / location" value={form.footer.officeRegion} maxLength={180}
            onChange={(officeRegion) => updateSection('footer', { ...form.footer, officeRegion })} />
          <Field label="Public telephone" value={form.footer.telephone} maxLength={80} type="tel"
            onChange={(telephone) => updateSection('footer', { ...form.footer, telephone })} />
          <Field label="Official website" value={form.footer.website} maxLength={255} type="url"
            onChange={(website) => updateSection('footer', { ...form.footer, website })} />
          <Field label="Public contact email" value={form.footer.contactEmail} maxLength={254} type="email"
            onChange={(contactEmail) => updateSection('footer', { ...form.footer, contactEmail })} />
          <Field label="Safeguarding email" value={form.footer.safeguardingEmail} maxLength={254} type="email"
            onChange={(safeguardingEmail) => updateSection('footer', { ...form.footer, safeguardingEmail })} />
        </div>
        <div className="mt-5">
          <h4 className="text-sm font-semibold">Social links (HTTPS only)</h4>
          <div className="mt-3 space-y-3">
            {form.footer.socialLinks.map((social, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
                <Field label="Label" value={social.label} maxLength={40}
                  onChange={(label) => updateSection('footer', {
                    ...form.footer,
                    socialLinks: form.footer.socialLinks.map((item, itemIndex) => itemIndex === index ? { ...item, label } : item),
                  })} />
                <Field label="URL" value={social.url} maxLength={500} type="url"
                  onChange={(url) => updateSection('footer', {
                    ...form.footer,
                    socialLinks: form.footer.socialLinks.map((item, itemIndex) => itemIndex === index ? { ...item, url } : item),
                  })} />
                <button type="button" onClick={() => updateSection('footer', {
                  ...form.footer,
                  socialLinks: form.footer.socialLinks.filter((_, itemIndex) => itemIndex !== index),
                })} className="mt-6 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700">
                  Remove
                </button>
              </div>
            ))}
          </div>
          {form.footer.socialLinks.length < 8 && (
            <button type="button" onClick={() => updateSection('footer', {
              ...form.footer,
              socialLinks: [...form.footer.socialLinks, { label: '', url: '' }],
            })} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-sky-700 dark:text-sky-300">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add social link
            </button>
          )}
        </div>
      </section>

      <div className="sticky bottom-4 z-20 flex justify-end">
        <button type="button" disabled={saveMutation.isPending} onClick={() => {
          setMessage(null);
          setErrorMessage(null);
          saveMutation.mutate();
        }} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0B1F3A] px-5 text-sm font-semibold text-white shadow-lg disabled:opacity-60 dark:bg-[#00BCEB] dark:text-[#071324]">
          <Save className="h-4 w-4" aria-hidden="true" />
          {saveMutation.isPending ? 'Saving…' : 'Save and publish website content'}
        </button>
      </div>
    </div>
  );
}
