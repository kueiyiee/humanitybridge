import React, { useDeferredValue, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import { apiRequest } from '../../../services/api';
import { renderStoryBody } from '../../../app/utils/storyContent';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import CharacterCount from '@tiptap/extension-character-count';

export function AdminCasesPanel() {
  const { permissions } = useAuth();
  const canVerify = permissions.includes('admin:cases:verify');
  const canAssign = permissions.includes('admin:cases:assign');
  const canViewConfidential = permissions.includes('admin:cases:confidential');
  const qc = useQueryClient();
  const [notesById, setNotesById] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [coordinatorByCase, setCoordinatorByCase] = useState<Record<number, string>>({});
  const [assignmentReasonByCase, setAssignmentReasonByCase] = useState<Record<number, string>>({});

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-cases'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: number;
          referenceCode: string;
          title: string;
          publicSummary: string;
          status: string;
          isPublic: boolean;
          beneficiaryConsentObtained: boolean;
          isChildRelated: boolean;
          guardianConsentObtained: boolean;
          documents: Array<{
            id: number;
            mediaId: number | null;
            documentType: string;
            originalFilename: string;
            isConfidential: boolean;
            createdAt: string;
          }>;
          statusHistory: Array<{
            previousStatus: string | null;
            newStatus: string;
            reason: string | null;
            changedAt: string;
            changedByName: string | null;
          }>;
          urgencyLevel: string;
          affectedCount: number;
          beneficiaryFullName: string | null;
          beneficiaryAgeBand: string | null;
          beneficiaryGender: string | null;
          householdSize: number | null;
          beneficiaryPreferredLanguage: string | null;
          beneficiaryNeedsNotes: string | null;
          privateContactName: string | null;
          privateContactPhone: string | null;
          privateLocationNotes: string | null;
          coordinatorName: string | null;
          coordinatorId: number;
          categoryName: string;
          regionName: string;
        }>
      >('/admin/cases'),
  });
  const { data: usersData } = useQuery({
    queryKey: ['admin-coordinators'],
    queryFn: () => apiRequest<Array<{ id: number; displayName: string | null; role: string; status: string; region: string | null }>>('/admin/coordinators'),
    enabled: canAssign,
  });

  const decideCase = async (id: number, decision: string, publishPublicly: boolean) => {
    const notes = (notesById[id] || '').trim();
    if (notes.length < 8) {
      setFeedback('Enter at least 8 characters of case-specific review notes before deciding.');
      return;
    }
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await apiRequest(`/admin/cases/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, notes, publishPublicly }),
      });
      setFeedback(res.message);
      setNotesById((current) => ({ ...current, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-cases'] });
      await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'The case decision could not be saved.');
    } finally {
      setBusyId(null);
    }
  };
  const assignCoordinator = async (caseId: number) => {
    const coordinatorId = Number(coordinatorByCase[caseId]);
    const reason = (assignmentReasonByCase[caseId] || '').trim();
    if (!coordinatorId || reason.length < 8) {
      setFeedback('Select an active coordinator and enter at least 8 characters explaining the assignment.');
      return;
    }
    setBusyId(caseId);
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/cases/${caseId}/assign-coordinator`, {
        method: 'PATCH',
        body: JSON.stringify({ coordinatorId, reason }),
      });
      setFeedback(response.message);
      setAssignmentReasonByCase((current) => ({ ...current, [caseId]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-cases'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Coordinator assignment could not be saved.');
    } finally {
      setBusyId(null);
    }
  };
  const openCaseEvidence = async (mediaId: number) => {
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setFeedback('Allow pop-ups to open confidential case evidence.');
      return;
    }
    viewer.opener = null;
    try {
      const response = await apiRequest<{ signedUrl: string }>(`/media/private/${mediaId}/signed-url`);
      viewer.location.href = response.data.signedUrl;
    } catch (actionError) {
      viewer.close();
      setFeedback(actionError instanceof Error ? actionError.message : 'Confidential evidence could not be opened.');
    }
  };
  const cases = (data?.data || []).filter((c) =>
    (statusFilter === 'ALL' || c.status === statusFilter) &&
    (!search || `${c.referenceCode} ${c.title} ${c.regionName} ${c.coordinatorName || ''}`.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div className="hb-admin-cases hb-admin-browser space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-editorial text-2xl font-semibold">Case Management & Verification</h2>
      </div>
      {feedback && <p role="status" className="text-xs font-medium text-[#16865D]">{feedback}</p>}
      {isError && <p role="alert" className="text-sm text-rose-600">{error instanceof Error ? error.message : 'Case records could not be loaded.'} <button type="button" onClick={() => refetch()} className="underline">Retry</button></p>}
      <div className="flex flex-col sm:flex-row gap-3">
        <input aria-label="Search cases" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reference, title, region or coordinator"
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <select aria-label="Filter cases by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm">
          {['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'VERIFIED', 'REJECTED', 'CLOSED'].map((status) =>
            <option key={status} value={status}>{status === 'ALL' ? 'All statuses' : status.replace('_', ' ')}</option>)}
        </select>
      </div>
      {isLoading && <p className="text-sm text-slate-500">Loading case records…</p>}
      {data && cases.length === 0 && <p className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">No cases match these filters.</p>}

      <div className="space-y-4">
        {cases.map((c) => (
          <article key={c.id} className="hb-case-card bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">
                  {c.referenceCode} · {c.categoryName} · {c.regionName} · {c.urgencyLevel}
                </p>
                <h3 className="mt-1 font-editorial text-xl font-semibold">{c.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{c.publicSummary}</p>
                <p className="text-xs text-[#748196] mt-1">
                  Coordinator: {c.coordinatorName || 'Field Desk'} · Affected: {c.affectedCount} · Public: {c.isPublic ? 'Yes' : 'No'}
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold px-3 py-1 rounded bg-slate-100 dark:bg-slate-800">
                {c.status}
              </span>
            </div>

            {canViewConfidential && <details className="hb-beneficiary-vault rounded-xl border border-amber-200/70 bg-amber-50/60 p-4 text-xs dark:border-amber-900/60 dark:bg-amber-950/20"><summary className="cursor-pointer font-bold text-amber-900 dark:text-amber-200">Restricted beneficiary information · authorized access only</summary><div className="mt-3 space-y-1.5 border-t border-amber-200/70 pt-3 dark:border-amber-900/60">
              <p className="font-semibold text-amber-900 dark:text-amber-200">Confidential Verification Vault (Admin Only)</p>
              <p>Beneficiary: {c.beneficiaryFullName} · {c.beneficiaryAgeBand} · {c.beneficiaryGender}</p>
              <p>Household size: {c.householdSize} · Preferred language: {c.beneficiaryPreferredLanguage || 'Not recorded'}</p>
              {c.beneficiaryNeedsNotes && <p>Priority/accessibility notes: {c.beneficiaryNeedsNotes}</p>}
              <p>Contact: {c.privateContactName} ({c.privateContactPhone})</p>
              <p>Notes: {c.privateLocationNotes}</p>
            </div></details>}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold">Supporting evidence:</span>
              {c.documents.length === 0 && <span className="text-slate-500">No evidence attached.</span>}
              {c.documents.map((document) => (
                <button key={document.id} type="button" disabled={!document.mediaId}
                  onClick={() => document.mediaId && openCaseEvidence(document.mediaId)}
                  className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-medium disabled:opacity-50">
                  {document.originalFilename} · {document.documentType}
                </button>
              ))}
            </div>
            <details className="text-xs">
              <summary className="cursor-pointer font-semibold">Case history ({c.statusHistory.length})</summary>
              <ul className="mt-2 space-y-1 text-slate-500">
                {c.statusHistory.map((entry, index) => (
                  <li key={`${c.id}-${index}`}>{entry.changedByName || 'Account'} · {entry.previousStatus || 'Created'} → {entry.newStatus} · {entry.changedAt}{entry.reason ? ` · ${entry.reason}` : ''}</li>
                ))}
                {c.statusHistory.length === 0 && <li>No case history recorded.</li>}
              </ul>
            </details>
            {canAssign && <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <select aria-label={`Coordinator for ${c.referenceCode}`} value={coordinatorByCase[c.id] ?? String(c.coordinatorId)}
                onChange={(event) => setCoordinatorByCase((current) => ({ ...current, [c.id]: event.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-xs">
                {(usersData?.data || []).map((user) =>
                  <option key={user.id} value={user.id}>{user.displayName || `Coordinator ${user.id}`}</option>)}
              </select>
              <input aria-label={`Assignment reason for ${c.referenceCode}`} value={assignmentReasonByCase[c.id] || ''}
                onChange={(event) => setAssignmentReasonByCase((current) => ({ ...current, [c.id]: event.target.value }))}
                placeholder="Reason for assigning or reassigning this case"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-xs" />
              <button type="button" disabled={busyId === c.id || !coordinatorByCase[c.id] || Number(coordinatorByCase[c.id]) === c.coordinatorId}
                onClick={() => assignCoordinator(c.id)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">Assign coordinator</button>
            </div>}
            {c.isChildRelated && !c.guardianConsentObtained && (
              <p className="text-xs text-rose-600">Guardian consent is not recorded. Verification is blocked until consent is documented.</p>
            )}
            {!c.beneficiaryConsentObtained && (
              <p className="text-xs text-amber-700 dark:text-amber-300">Beneficiary consent is not recorded; this case cannot be published publicly.</p>
            )}

            {canVerify && <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                placeholder="Enter verification notes or information request..."
                value={notesById[c.id] || ''}
                onChange={(e) => setNotesById((p) => ({ ...p, [c.id]: e.target.value }))}
                className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {c.status === 'SUBMITTED' && <button
                  type="button"
                  disabled={busyId === c.id || notesById[c.id]?.trim().length < 8}
                  onClick={() => decideCase(c.id, 'UNDER_REVIEW', false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50"
                >
                  Begin Review
                </button>}
                {c.status === 'UNDER_REVIEW' && <button
                  type="button"
                  disabled={busyId === c.id || notesById[c.id]?.trim().length < 8 || (c.isChildRelated && !c.guardianConsentObtained)}
                  onClick={() => decideCase(c.id, 'VERIFIED', false)}
                  className="px-3.5 py-2 rounded-lg bg-[#16865D] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Verify Privately
                </button>}
                {c.status === 'UNDER_REVIEW' && <button
                  type="button"
                  disabled={busyId === c.id || notesById[c.id]?.trim().length < 8 || !c.beneficiaryConsentObtained || (c.isChildRelated && !c.guardianConsentObtained)}
                  onClick={() => decideCase(c.id, 'VERIFIED', true)}
                  className="px-3.5 py-2 rounded-lg bg-[#16865D] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Verify & Publish
                </button>}
                {c.status === 'UNDER_REVIEW' && <button
                  type="button"
                  disabled={busyId === c.id || notesById[c.id]?.trim().length < 8}
                  onClick={() => decideCase(c.id, 'INFO_REQUESTED', false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50"
                >
                  Request Info
                </button>}
                {c.status === 'UNDER_REVIEW' && <button
                  type="button"
                  disabled={busyId === c.id || notesById[c.id]?.trim().length < 8}
                  onClick={() => decideCase(c.id, 'REJECTED', false)}
                  className="px-3.5 py-2 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-400 text-xs font-semibold disabled:opacity-50"
                >
                  Reject
                </button>}
                {c.status === 'VERIFIED' && <button type="button" disabled={busyId === c.id || notesById[c.id]?.trim().length < 8}
                  onClick={() => decideCase(c.id, 'CLOSED', false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">
                  Close case
                </button>}
              </div>
            </div>}
          </article>
        ))}
      </div>
    </div>
  );
}

type AdminStoryMediaDraft = { url: string; altText: string; caption: string };

type AdminStoryDraft = {
  id: number;
  title: string;
  slug: string;
  categoryId: number;
  regionName: string;
  countryName?: string | null;
  stateRegionName?: string | null;
  communityName?: string | null;
  tags?: string[];
  isFeatured?: boolean;
  internalEditorialNotes?: string | null;
  excerpt: string;
  body: string;
  coverImageUrl: string | null;
  coverAltText: string | null;
  anonymousPublication: boolean;
  isMinorSubject: boolean;
  consentStory: boolean;
  consentMedia: boolean;
  consentIdentity: boolean;
  guardianConsentRecorded: boolean;
  consentReference?: string | null;
  consentEvidenceMediaId?: number | null;
  hasConsentEvidence?: boolean;
  consentExpiresAt?: string | null;
  media: AdminStoryMediaDraft[];
};

type AdminStoryRecord = AdminStoryDraft & {
  creatorUserId: number;
  categoryName: string;
  authorName: string | null;
  status: string;
  consentVerificationStatus: 'MISSING' | 'EXPIRED' | 'PENDING' | 'VERIFIED';
  hasConsentEvidence: boolean;
  consentVerifiedByName: string | null;
  consentVerifiedAt: string | null;
  identityTextReviewed: boolean;
  identityMediaReviewed: boolean;
  identityDetailsReviewed: boolean;
  identityProtectionReviewedByName: string | null;
  identityProtectionReviewedAt: string | null;
  withdrawnAt: string | null;
  coverImageUrl: string | null;
  coverAltText: string | null;
  versionCount: number;
  createdAt: string;
  reviewHistory: Array<{
    decision: string;
    editorialNotes: string | null;
    reviewedAt: string;
    reviewerName: string | null;
  }>;
  assignments: Array<{
    reviewerId: number;
    assignmentReason: string;
    assignedAt: string;
    reviewerName: string | null;
  }>;
  comments: Array<{
    commentBody: string;
    createdAt: string;
    authorName: string | null;
  }>;
  publicationHistory: Array<{
    publishedByName: string | null;
    scheduledFor: string | null;
    publishedAt: string;
  }>;
};

type AdminStoryMeta = {
  stats: {
    totalStories: number;
    drafts: number;
    pendingReview: number;
    approved: number;
    published: number;
    consentReviewRequired: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

function AdminStoryComposer({
  story,
  onCancel,
  onSaved,
  canSafeguard,
}: {
  story?: AdminStoryDraft | null;
  onCancel: () => void;
  onSaved: (message: string) => void;
  canSafeguard: boolean;
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [regionName, setRegionName] = useState('');
  const [countryName, setCountryName] = useState('');
  const [stateRegionName, setStateRegionName] = useState('');
  const [communityName, setCommunityName] = useState('');
  const [tags, setTags] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [internalEditorialNotes, setInternalEditorialNotes] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverAltText, setCoverAltText] = useState('');
  const [anonymousPublication, setAnonymousPublication] = useState(false);
  const [isMinorSubject, setIsMinorSubject] = useState(false);
  const [consentStory, setConsentStory] = useState(false);
  const [consentMedia, setConsentMedia] = useState(false);
  const [consentIdentity, setConsentIdentity] = useState(false);
  const [guardianConsentRecorded, setGuardianConsentRecorded] = useState(false);
  const [consentReference, setConsentReference] = useState('');
  const [consentEvidenceMediaId, setConsentEvidenceMediaId] = useState<number | null>(null);
  const [consentEvidenceName, setConsentEvidenceName] = useState('');
  const [consentExpiresAt, setConsentExpiresAt] = useState('');
  const [media, setMedia] = useState<AdminStoryMediaDraft[]>([]);
  const [uploadAltText, setUploadAltText] = useState('');
  const [uploadPlacement, setUploadPlacement] = useState<'FEATURED' | 'GALLERY'>('FEATURED');
  const [imageCaptionInput, setImageCaptionInput] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadState, setUploadState] = useState('');
  const [saveStatus, setSaveStatus] = useState<'Saved' | 'Saving' | 'Unsaved'>('Saved');
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const qc = useQueryClient();
  const taxonomy = useQuery({
    queryKey: ['taxonomy'],
    queryFn: () => apiRequest<{ storyCategories: Array<{ id: number; name: string }> }>('/meta/taxonomy'),
  });
  const storyCategories = taxonomy.data?.data?.storyCategories || [];
  const library = useQuery({
    queryKey: ['media-library'],
    queryFn: () => apiRequest<Array<{
      id: number;
      safeFilename: string;
      publicUrl: string;
      mimeType: string;
      sizeBytes: number;
      altText: string | null;
      usageCount: number;
    }>>('/media/library'),
    enabled: showLibrary,
  });

  useEffect(() => {
    setTitle(story?.title || '');
    setSlug(story?.slug || '');
    setSlugEdited(Boolean(story?.slug));
    setCategoryId(story ? String(story.categoryId) : '');
    setRegionName(story?.regionName || '');
    setCountryName(story?.countryName || '');
    setStateRegionName(story?.stateRegionName || '');
    setCommunityName(story?.communityName || '');
    setTags((story?.tags || []).join(', '));
    setIsFeatured(story?.isFeatured || false);
    setInternalEditorialNotes(story?.internalEditorialNotes || '');
    setExcerpt(story?.excerpt || '');
    setBody(story?.body || '');
    setCoverImageUrl(story?.coverImageUrl || '');
    setCoverAltText(story?.coverAltText || '');
    setAnonymousPublication(story?.anonymousPublication || false);
    setIsMinorSubject(story?.isMinorSubject || false);
    setConsentStory(story?.consentStory || false);
    setConsentMedia(story?.consentMedia || false);
    setConsentIdentity(story?.consentIdentity || false);
    setGuardianConsentRecorded(story?.guardianConsentRecorded || false);
    setConsentReference(story?.consentReference || '');
    setConsentEvidenceMediaId(story?.consentEvidenceMediaId || null);
    setConsentEvidenceName(story?.hasConsentEvidence || story?.consentEvidenceMediaId
      ? 'Private consent document attached'
      : '');
    setConsentExpiresAt(story?.consentExpiresAt ? story.consentExpiresAt.slice(0, 16) : '');
    setMedia(story?.media || []);
    setError(null);
  }, [story]);

  useEffect(() => {
    if (!slugEdited && title.trim()) {
      setSlug(title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 180));
    }
  }, [title, slugEdited]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false, heading: { levels: [2, 3, 4] } }),
      Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer' } }),
      Image.configure({ inline: false, allowBase64: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      CharacterCount,
    ],
    content: story?.body || '',
    onUpdate: ({ editor: currentEditor }) => setBody(currentEditor.getHTML()),
  });

  useEffect(() => {
    if (editor && story && editor.getHTML() !== (story.body || '')) {
      editor.commands.setContent(story.body || '');
    }
  }, [editor, story]);

  const formatBody = (prefix: string, suffix = '') => {
    const textarea = bodyRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selection = body.slice(start, end) || 'text';
    const next = `${body.slice(0, start)}${prefix}${selection}${suffix}${body.slice(end)}`;
    setBody(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + prefix.length + selection.length + suffix.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const uploadStoryImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const description = uploadAltText.trim();
    const letterCount = Array.from(description)
      .filter((character) => character.toLowerCase() !== character.toUpperCase()).length;
    if (description.length < 10 || letterCount < 3) {
      setError('Write a meaningful image description of at least 10 characters before uploading.');
      return;
    }
    if (uploadPlacement === 'GALLERY' && media.length >= 12) {
      setError('A story can include up to 12 gallery images.');
      return;
    }
    setError(null);
    setUploadState('Uploading image…');
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'PUBLIC_STORY');
    formData.append('altText', description);
    try {
      const response = await apiRequest<{ publicUrl: string | null }>('/media/upload', {
        method: 'POST',
        body: formData,
      });
      if (!response.data.publicUrl) throw new Error('The server did not return a stored media URL.');
      if (uploadPlacement === 'FEATURED') {
        setCoverImageUrl(response.data.publicUrl);
        setCoverAltText(description);
      } else {
        setMedia((current) => [...current, {
          url: response.data.publicUrl!,
          altText: description,
          caption: imageCaptionInput.trim(),
        }]);
      }
      setUploadAltText('');
      setImageCaptionInput('');
      void qc.invalidateQueries({ queryKey: ['media-library'] });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed.');
    } finally {
      setUploadState('');
    }
  };

  const uploadConsentEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Consent evidence must be 5 MB or smaller.');
      return;
    }
    setError(null);
    setUploadState('Uploading private consent evidence…');
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'PRIVATE_STORY_CONSENT');
    try {
      const response = await apiRequest<{ id: number }>('/media/upload', {
        method: 'POST',
        body: formData,
      });
      setConsentEvidenceMediaId(response.data.id);
      setConsentEvidenceName(file.name);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Private consent evidence could not be uploaded.');
    } finally {
      setUploadState('');
    }
  };

  const openConsentEvidence = async () => {
    if (!consentEvidenceMediaId || !canSafeguard) return;
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setError('Allow pop-ups to open restricted consent evidence.');
      return;
    }
    viewer.opener = null;
    try {
      const response = await apiRequest<{ signedUrl: string }>(`/media/private/${consentEvidenceMediaId}/signed-url`);
      viewer.location.href = response.data.signedUrl;
    } catch (openError) {
      viewer.close();
      setError(openError instanceof Error ? openError.message : 'Consent evidence could not be opened.');
    }
  };

  const saveStory = async (saveAsDraft: boolean) => {
    setError(null);
    if (!title.trim() || !categoryId || regionName.trim().length < 2 ||
      excerpt.trim().length < 20 || body.trim().length < 80) {
      setError('Complete the title, category, region, short description, and story (at least 80 characters).');
      return;
    }
    const meaningfulAlt = (value: string) => value.trim().length >= 10 &&
      Array.from(value.trim()).filter((character) => character.toLowerCase() !== character.toUpperCase()).length >= 3;
    if (coverImageUrl.trim() && !meaningfulAlt(coverAltText)) {
      setError('Add a meaningful description for the featured image (at least 10 characters).');
      return;
    }
    if (media.some((image) => !meaningfulAlt(image.altText))) {
      setError('Every gallery image needs a meaningful alternative text description.');
      return;
    }
    if (!saveAsDraft) {
      if (!consentStory || consentReference.trim().length < 3 ||
        !(consentEvidenceMediaId || story?.hasConsentEvidence)) {
        setError('Submitting for review requires documented consent, a reference, and private evidence.');
        return;
      }
      if ((coverImageUrl || media.length) && !consentMedia) {
        setError('Documented media consent is required before submitting images.');
        return;
      }
      if (!anonymousPublication && !consentIdentity) {
        setError('Record identity consent or choose identity-protected publication.');
        return;
      }
      if (isMinorSubject && !guardianConsentRecorded) {
        setError('Guardian consent must be recorded before submitting a minor-related story.');
        return;
      }
    }
    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim(),
        categoryId: Number(categoryId),
        regionName: regionName.trim(),
        countryName: countryName.trim() || undefined,
        stateRegionName: stateRegionName.trim() || undefined,
        communityName: communityName.trim() || undefined,
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        isFeatured,
        internalEditorialNotes: internalEditorialNotes.trim() || undefined,
        excerpt: excerpt.trim(),
        body: body.trim(),
        coverImageUrl: coverImageUrl.trim() || undefined,
        coverAltText: coverAltText.trim() || undefined,
        anonymousPublication,
        isMinorSubject,
        consentStory,
        consentMedia,
        consentIdentity,
        guardianConsentRecorded,
        consentReference: consentReference.trim() || undefined,
        consentEvidenceMediaId: consentEvidenceMediaId || undefined,
        consentExpiresAt: consentExpiresAt ? new Date(consentExpiresAt).toISOString() : undefined,
        saveAsDraft,
        media,
      };
      const response = await apiRequest<{ id: number; status: string }>(
        story ? `/admin/stories/${story.id}` : '/admin/stories',
        { method: story ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
      );
      onSaved(response.message);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The story could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!story || !title.trim() || !categoryId || !regionName.trim() || !slug.trim()) return;
    setSaveStatus('Unsaved');
    const timeout = window.setTimeout(async () => {
      setSaveStatus('Saving');
      try {
        await apiRequest(`/admin/stories/${story.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            slug: slug.trim(),
            categoryId: Number(categoryId),
            regionName: regionName.trim(),
            countryName: countryName.trim() || undefined,
            stateRegionName: stateRegionName.trim() || undefined,
            communityName: communityName.trim() || undefined,
            tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
            isFeatured,
            internalEditorialNotes: internalEditorialNotes.trim() || undefined,
            excerpt: excerpt.trim(),
            body: body.trim(),
            coverImageUrl: coverImageUrl.trim() || undefined,
            coverAltText: coverAltText.trim() || undefined,
            anonymousPublication,
            isMinorSubject,
            consentStory,
            consentMedia,
            consentIdentity,
            guardianConsentRecorded,
            consentReference: consentReference.trim() || undefined,
            consentEvidenceMediaId: consentEvidenceMediaId || undefined,
            consentExpiresAt: consentExpiresAt ? new Date(consentExpiresAt).toISOString() : undefined,
            saveAsDraft: true,
            media,
          }),
        });
        setSaveStatus('Saved');
        void qc.invalidateQueries({ queryKey: ['admin-stories'] });
      } catch (autosaveError) {
        setSaveStatus('Unsaved');
        setError(autosaveError instanceof Error ? autosaveError.message : 'Autosave failed.');
      }
    }, 4000);
    return () => window.clearTimeout(timeout);
  }, [title, slug, categoryId, regionName, countryName, stateRegionName, communityName, tags, isFeatured,
    internalEditorialNotes, excerpt, body, coverImageUrl, coverAltText, anonymousPublication, isMinorSubject,
    consentStory, consentMedia, consentIdentity, guardianConsentRecorded, consentReference, consentEvidenceMediaId,
    consentExpiresAt, media, story, qc]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">HumanityBridge SS Editorial</p>
          <h3 className="mt-1 font-editorial text-2xl font-semibold">{story ? 'Edit story' : 'Create a story'}</h3>
          <p className="mt-1 text-sm text-slate-500">
            Stories stay private until approved and published.
          </p>
          <p className="mt-2 text-xs font-semibold text-slate-500" role="status">
            {saveStatus === 'Saved' ? 'All changes saved' : saveStatus === 'Saving' ? 'Saving changes…' : 'Unsaved changes'}
          </p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm">
          Close
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-rose-50 dark:bg-rose-950/30 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}

      <fieldset className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-[#071324]/45 sm:p-5">
        <legend className="px-2 font-semibold">Story details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium sm:col-span-2">Story title <span className="text-rose-600">Required</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium sm:col-span-2">Permanent URL slug <span className="text-slate-500">Optional</span>
            <div className="mt-1 flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
              <span className="px-3 text-xs text-slate-500">/stories/</span>
              <input value={slug} onChange={(event) => { setSlugEdited(true); setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 180)); }}
                aria-describedby="story-slug-help"
                className="min-w-0 flex-1 bg-transparent px-2 py-2.5 outline-none" />
            </div>
            <span id="story-slug-help" className="mt-1 block text-xs font-normal text-slate-500">
              Generated from the title; edit to customize.
            </span>
          </label>
          <label className="text-sm font-medium sm:col-span-2">Short description <span className="text-rose-600">Required</span>
            <textarea value={excerpt} onChange={(event) => setExcerpt(event.target.value)} minLength={20} maxLength={400} rows={3} required
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <span className="mt-1 block text-xs font-normal text-slate-500">20–400 characters. This text is public.</span>
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5">
        <legend className="px-2 font-semibold">Story narrative</legend>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-2 text-sm font-medium">Story editor</span>
          {[
            ['Bold', () => editor?.chain().focus().toggleBold().run(), 'font-bold'],
            ['Italic', () => editor?.chain().focus().toggleItalic().run(), 'italic'],
            ['H2', () => editor?.chain().focus().toggleHeading({ level: 2 }).run(), ''],
            ['H3', () => editor?.chain().focus().toggleHeading({ level: 3 }).run(), ''],
            ['Quote', () => editor?.chain().focus().toggleBlockquote().run(), ''],
            ['List', () => editor?.chain().focus().toggleBulletList().run(), ''],
            ['Ordered', () => editor?.chain().focus().toggleOrderedList().run(), ''],
            ['Link', () => {
              const url = window.prompt('Link URL');
              if (url) editor?.chain().focus().setLink({ href: url }).run();
            }, ''],
            ['Undo', () => editor?.chain().focus().undo().run(), ''],
            ['Redo', () => editor?.chain().focus().redo().run(), ''],
          ].map(([label, action, style]) => (
            <button key={String(label)} type="button" onClick={() => (action as () => void)()}
              className={`rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs ${String(style)}`}>
              {String(label)}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-500">
            {editor?.storage.characterCount.words() || 0} words · ~{Math.max(1, Math.ceil((editor?.storage.characterCount.words() || 0) / 200))} min
          </span>
        </div>
        <EditorContent editor={editor} aria-label="Story content"
          className="min-h-64 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm leading-7 [&_.tiptap]:min-h-56 [&_.tiptap]:outline-none [&_.tiptap_h2]:text-xl [&_.tiptap_h3]:text-lg [&_.tiptap_blockquote]:border-l-2 [&_.tiptap_blockquote]:pl-3" />
        <p className="text-xs text-slate-500">The narrative must contain at least 80 characters. Do not include private names, contact details, or precise locations.</p>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5">
        <legend className="px-2 font-semibold">Media</legend>
        <p className="text-xs text-slate-500">Select approved media or upload an image. URL entry is not used in the composer.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Use image as
            <select value={uploadPlacement} onChange={(event) => setUploadPlacement(event.target.value as 'FEATURED' | 'GALLERY')}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5">
              <option value="FEATURED">Featured image</option>
              <option value="GALLERY">Gallery image</option>
            </select>
          </label>
          <label className="text-sm font-medium">Meaningful image description <span className="text-rose-600">Required</span>
            <input value={uploadAltText} onChange={(event) => setUploadAltText(event.target.value)} maxLength={255}
              aria-describedby="image-description-help"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
            <span id="image-description-help" className="mt-1 block text-xs font-normal text-slate-500">Describe the visible content, not the filename (at least 10 characters).</span>
          </label>
          {uploadPlacement === 'GALLERY' && <label className="text-sm font-medium sm:col-span-2">Caption <span className="text-slate-500">Optional</span>
            <input value={imageCaptionInput} onChange={(event) => setImageCaptionInput(event.target.value)} maxLength={500}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>}
          <label className="cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm font-semibold sm:col-span-2">
            Upload image
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif"
              aria-label="Upload story image" onChange={(event) => void uploadStoryImage(event)} className="sr-only" />
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="button" onClick={() => setShowLibrary((current) => !current)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm">
              {showLibrary ? 'Hide media library' : 'Browse media library'}
            </button>
            {uploadState && <span role="status" className="text-xs text-slate-500">{uploadState}</span>}
          </div>
        </div>
        {coverImageUrl && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
            <img src={coverImageUrl} alt="" aria-hidden="true" className="h-16 w-24 rounded object-cover" />
            <span className="text-sm font-medium">Featured image selected</span>
            <button type="button" onClick={() => { setCoverImageUrl(''); setCoverAltText(''); }}
              className="ml-auto rounded-lg border border-rose-300 px-3 py-1.5 text-xs text-rose-700">Remove featured image</button>
            <label className="w-full text-sm font-medium">Featured image description <span className="text-rose-600">Required</span>
              <input value={coverAltText} onChange={(event) => setCoverAltText(event.target.value)} maxLength={255}
                aria-label="Featured image alternative text"
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
            </label>
          </div>
        )}
        {showLibrary && (
          <div className="space-y-2">
            {library.isLoading && <p role="status" className="text-sm text-slate-500">Loading media library…</p>}
            {library.isError && <p role="alert" className="text-sm text-rose-600">Media library could not be loaded. <button type="button" onClick={() => void library.refetch()} className="underline">Retry</button></p>}
            <div className="grid max-h-72 gap-3 overflow-auto sm:grid-cols-2">
              {(library.data?.data || []).map((item) => (
                <article key={item.id} className="flex gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5">
                  <img src={item.publicUrl} alt="" aria-hidden="true" className="h-16 w-20 shrink-0 rounded object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{item.altText || item.safeFilename}</p>
                    <p className="text-xs text-slate-500">{item.usageCount} use{item.usageCount === 1 ? '' : 's'}</p>
                    <div className="mt-2 flex gap-3">
                      <button type="button" onClick={() => { setCoverImageUrl(item.publicUrl); setCoverAltText(item.altText || ''); }} className="text-xs font-semibold underline">Use as featured</button>
                      <button type="button" disabled={media.length >= 12} onClick={() => setMedia((current) => [...current, {
                        url: item.publicUrl, altText: item.altText || '', caption: '',
                      }])} className="text-xs font-semibold underline disabled:opacity-50">Add to gallery</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!library.isLoading && !library.isError && !(library.data?.data || []).length &&
              <p className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-4 text-sm text-slate-500">No previously uploaded images are available.</p>}
          </div>
        )}
        {media.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold">Gallery images ({media.length}/12)</h4>
            {media.map((image, index) => (
              <div key={`${image.url}-${index}`} className="grid gap-2 rounded-lg border border-slate-200 dark:border-slate-700 p-3 sm:grid-cols-[5rem_1fr_1fr_auto]">
                <img src={image.url} alt="" aria-hidden="true" className="h-16 w-20 rounded object-cover" />
                <label className="text-xs font-medium">Image description <span className="text-rose-600">Required</span>
                  <input value={image.altText} onChange={(event) => setMedia((current) => current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, altText: event.target.value } : item))}
                    aria-label={`Alternative text for gallery image ${index + 1}`}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-2" />
                </label>
                <label className="text-xs font-medium">Caption <span className="text-slate-500">Optional</span>
                  <input value={image.caption} onChange={(event) => setMedia((current) => current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, caption: event.target.value } : item))}
                    aria-label={`Caption for gallery image ${index + 1}`}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-2" />
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  <button type="button" disabled={index === 0} onClick={() => setMedia((current) => {
                    const next = [...current];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    return next;
                  })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:opacity-40" aria-label={`Move gallery image ${index + 1} up`}>Up</button>
                  <button type="button" disabled={index === media.length - 1} onClick={() => setMedia((current) => {
                    const next = [...current];
                    [next[index], next[index + 1]] = [next[index + 1], next[index]];
                    return next;
                  })} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:opacity-40" aria-label={`Move gallery image ${index + 1} down`}>Down</button>
                  <button type="button" onClick={() => setMedia((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    className="rounded-lg border border-rose-300 px-2.5 py-2 text-xs text-rose-700">Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5">
        <legend className="px-2 font-semibold">Classification</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Category <span className="text-rose-600">Required</span>
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required
              disabled={taxonomy.isLoading || taxonomy.isError || storyCategories.length === 0}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5">
              <option value="">Select a category</option>
              {storyCategories.map((category) =>
                <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            {taxonomy.isLoading && <span role="status" className="mt-1 block text-xs text-slate-500">Loading story categories…</span>}
            {taxonomy.isError && <span role="alert" className="mt-1 block text-xs text-rose-600">
              Story categories could not be loaded. <button type="button" onClick={() => void taxonomy.refetch()} className="underline">Retry</button>
            </span>}
            {!taxonomy.isLoading && !taxonomy.isError && storyCategories.length === 0 &&
              <span role="alert" className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                No story categories are configured. A category is required before this story can be saved.
              </span>}
          </label>
          <label className="text-sm font-medium">General community or region <span className="text-rose-600">Required</span>
            <input value={regionName} onChange={(event) => setRegionName(event.target.value)} maxLength={120} required
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium">Country <span className="text-slate-500">Optional</span>
            <input value={countryName} onChange={(event) => setCountryName(event.target.value)} maxLength={120}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium">State or province <span className="text-slate-500">Optional</span>
            <input value={stateRegionName} onChange={(event) => setStateRegionName(event.target.value)} maxLength={120}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium">Community <span className="text-slate-500">Optional</span>
            <input value={communityName} onChange={(event) => setCommunityName(event.target.value)} maxLength={120}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium">Tags <span className="text-slate-500">Optional</span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="water, maternal care, resilience"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input type="checkbox" checked={isFeatured} onChange={(event) => setIsFeatured(event.target.checked)} />
            Feature this story on public editorial surfaces <span className="font-normal text-slate-500">Optional</span>
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-amber-300/70 bg-amber-50/50 p-4 dark:border-amber-900/60 dark:bg-amber-950/10 sm:p-5">
        <legend className="px-2 font-semibold">Consent & safeguarding</legend>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          A checkbox is not proof of consent. A safeguarding reviewer must verify the private document and complete identity-protection checks before publication.
        </p>
        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={consentStory} onChange={(event) => setConsentStory(event.target.checked)} />
            <span>Documented story consent has been obtained.</span>
          </label>
          {Boolean(coverImageUrl || media.length) && <label className="flex items-start gap-2">
            <input type="checkbox" checked={consentMedia} onChange={(event) => setConsentMedia(event.target.checked)} />
            <span>Documented consent covers the selected images.</span>
          </label>}
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={anonymousPublication} onChange={(event) => setAnonymousPublication(event.target.checked)} />
            <span>Protect the subject's identity in public.</span>
          </label>
          {!anonymousPublication && !isMinorSubject && <label className="flex items-start gap-2">
            <input type="checkbox" checked={consentIdentity} onChange={(event) => setConsentIdentity(event.target.checked)} />
            <span>Documented consent allows named publication.</span>
          </label>}
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={isMinorSubject} onChange={(event) => {
              const isMinor = event.target.checked;
              setIsMinorSubject(isMinor);
              if (isMinor) setAnonymousPublication(true);
              else setGuardianConsentRecorded(false);
            }} />
            <span>This story includes a person under 18.</span>
          </label>
          {isMinorSubject && <label className="ml-6 flex items-start gap-2">
            <input type="checkbox" checked={guardianConsentRecorded} onChange={(event) => setGuardianConsentRecorded(event.target.checked)} />
            <span>Documented guardian consent has been obtained.</span>
          </label>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Consent document reference <span className="text-slate-500">Required to submit</span>
            <input value={consentReference} onChange={(event) => setConsentReference(event.target.value)} maxLength={180}
              placeholder="Internal form or record reference"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <label className="text-sm font-medium">Consent expiry <span className="text-slate-500">Optional</span>
            <input type="datetime-local" value={consentExpiresAt} onChange={(event) => setConsentExpiresAt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
          </label>
          <div className="space-y-2 sm:col-span-2">
            <p className="text-sm font-medium">Private consent evidence <span className="text-slate-500">Required to submit</span></p>
            <p className="text-xs text-slate-500">Stored privately; never returned by public story or media endpoints.</p>
            <label className="inline-flex cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm font-semibold">
              Upload consent document
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/avif"
                aria-label="Upload private consent evidence" onChange={(event) => void uploadConsentEvidence(event)} className="sr-only" />
            </label>
            {consentEvidenceName && <span role="status" className="ml-3 text-xs text-slate-600 dark:text-slate-300">{consentEvidenceName}</span>}
            {canSafeguard && consentEvidenceMediaId && <button type="button" onClick={() => void openConsentEvidence()}
              className="ml-3 text-xs font-semibold underline">Open restricted evidence</button>}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5">
        <legend className="px-2 font-semibold">Editorial review</legend>
        <label className="block text-sm font-medium">Internal editorial notes <span className="text-slate-500">Optional · never public</span>
          <textarea value={internalEditorialNotes} onChange={(event) => setInternalEditorialNotes(event.target.value)}
            maxLength={4000} rows={3} placeholder="Private sourcing, safeguarding follow-up, or reviewer guidance"
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5" />
        </label>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 dark:border-slate-700 pt-4">
          <button type="button" disabled={busy || Boolean(uploadState) || storyCategories.length === 0} onClick={() => void saveStory(true)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Save draft</button>
          <button type="button" disabled={busy || Boolean(uploadState) || storyCategories.length === 0} onClick={() => void saveStory(false)}
            className="rounded-lg bg-[#151515] dark:bg-white px-4 py-2.5 text-sm font-semibold text-white dark:text-[#151515] disabled:opacity-50">
            {busy ? 'Saving…' : 'Submit for review'}
          </button>
        </div>
      </fieldset>
    </section>
  );
}

export function AdminStoriesPanel() {
  const { permissions } = useAuth();
  const canModerateStories = permissions.includes('admin:stories:moderate');
  const canPublishStories = permissions.includes('admin:stories:publish');
  const canSafeguard = permissions.includes('admin:safeguarding:manage');
  const qc = useQueryClient();
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingStory, setEditingStory] = useState<AdminStoryDraft | null>(null);
  const [translationPreview, setTranslationPreview] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [consentReviewOnly, setConsentReviewOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [notesById, setNotesById] = useState<Record<number, string>>({});
  const [consentNotesById, setConsentNotesById] = useState<Record<number, string>>({});
  const [identityReviewNotesById, setIdentityReviewNotesById] = useState<Record<number, string>>({});
  const [identityChecksById, setIdentityChecksById] = useState<Record<number, {
    text: boolean;
    media: boolean;
    identifyingDetails: boolean;
  }>>({});
  const [scheduleTimeById, setScheduleTimeById] = useState<Record<number, string>>({});
  const [reviewerById, setReviewerById] = useState<Record<number, string>>({});
  const [assignmentReasonById, setAssignmentReasonById] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-stories', deferredSearch, statusFilter, consentReviewOnly, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        search: deferredSearch,
        status: statusFilter,
        consentReviewRequired: String(consentReviewOnly),
      });
      return apiRequest<AdminStoryRecord[], AdminStoryMeta>(`/admin/stories?${params.toString()}`);
    },
  });
  const reviewersQuery = useQuery({
    queryKey: ['admin-story-reviewers'],
    queryFn: () => apiRequest<Array<{ id: number; role: string; displayName: string | null; region: string | null }>>('/admin/stories/reviewers'),
    enabled: canModerateStories,
  });

  const moderateStory = async (id: number, decision: string) => {
    if (decision === 'PUBLISHED') {
      const storyTitle = data?.data?.find((item) => item.id === id)?.title || 'this story';
      const confirmed = window.confirm(`Publish “${storyTitle}” now? It will become publicly visible. Only continue if editorial approval, consent verification and identity-protection checks are complete.`);
      if (!confirmed) return;
    }
    const editorialNotes = (notesById[id] || '').trim();
    if (editorialNotes.length < 8) {
      setFeedback('Enter at least 8 characters of story-specific editorial notes.');
      return;
    }
    const localScheduledTime = scheduleTimeById[id];
    const scheduledTimestamp = decision === 'SCHEDULED' && localScheduledTime
      ? new Date(localScheduledTime).getTime()
      : Number.NaN;
    if (decision === 'SCHEDULED' && (!Number.isFinite(scheduledTimestamp) || scheduledTimestamp <= Date.now())) {
      setFeedback('Choose a valid future publication date and time.');
      return;
    }
    const scheduledFor = decision === 'SCHEDULED' ? new Date(scheduledTimestamp).toISOString() : undefined;
    setBusyId(id);
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/stories/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, editorialNotes, ...(scheduledFor ? { scheduledFor } : {}) }),
      });
      setFeedback(response.message);
      setNotesById((current) => ({ ...current, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-stories'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'The moderation decision could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const assignReviewer = async (story: AdminStoryRecord) => {
    const reviewerId = Number(reviewerById[story.id]);
    const assignmentReason = (assignmentReasonById[story.id] || '').trim();
    if (!reviewerId || assignmentReason.length < 8) {
      setFeedback('Select an editor and explain the assignment in at least 8 characters.');
      return;
    }
    setBusyId(story.id);
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/stories/${story.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewerId, assignmentReason }),
      });
      setFeedback(response.message);
      setAssignmentReasonById((current) => ({ ...current, [story.id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-stories'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Editor assignment could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const verifyStoryConsent = async (id: number) => {
    const verificationNotes = (consentNotesById[id] || '').trim();
    if (verificationNotes.length < 8) {
      setFeedback('Record at least 8 characters describing how the consent document was checked.');
      return;
    }
    setBusyId(id);
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/stories/${id}/consent/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationNotes }),
      });
      setFeedback(response.message);
      setConsentNotesById((current) => ({ ...current, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-stories'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Consent verification could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const reviewIdentityProtection = async (id: number) => {
    const checks = identityChecksById[id] || { text: false, media: false, identifyingDetails: false };
    const reviewNotes = (identityReviewNotesById[id] || '').trim();
    if (!checks.text || !checks.media || !checks.identifyingDetails || reviewNotes.length < 8) {
      setFeedback('Complete all three identity-protection checks and record at least 8 characters of review notes.');
      return;
    }
    setBusyId(id);
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/stories/${id}/identity-protection/review`, {
        method: 'PATCH',
        body: JSON.stringify({ checks, reviewNotes }),
      });
      setFeedback(response.message);
      setIdentityReviewNotesById((current) => ({ ...current, [id]: '' }));
      setIdentityChecksById((current) => ({
        ...current,
        [id]: { text: false, media: false, identifyingDetails: false },
      }));
      await qc.invalidateQueries({ queryKey: ['admin-stories'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Identity-protection review could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const openConsentEvidence = async (mediaId: number) => {
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setFeedback('Allow pop-ups to open restricted consent evidence.');
      return;
    }
    viewer.opener = null;
    try {
      const response = await apiRequest<{ signedUrl: string }>(`/media/private/${mediaId}/signed-url`);
      viewer.location.href = response.data.signedUrl;
    } catch (actionError) {
      viewer.close();
      setFeedback(actionError instanceof Error ? actionError.message : 'Consent evidence could not be opened.');
    }
  };

  const requestTranslationDraft = async (id: number, targetLocale: string) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ translatedTitle: string; translatedExcerpt: string; providerStatus: string }>(
        `/admin/stories/${id}/translate-draft`,
        { method: 'POST', body: JSON.stringify({ targetLocale }) },
      );
      setTranslationPreview(
        `Draft (${targetLocale.toUpperCase()} · Human review required): ${res.data.translatedTitle} — ${res.data.translatedExcerpt}`,
      );
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Translation draft could not be prepared.');
    }
  };

  const stories = data?.data || [];
  const storyStats = data?.meta?.stats;
  const pagination = data?.meta?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-semibold">Stories & Editorial Moderation</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">Editorial decisions are audited. Publication stays blocked until documented consent and identity-protection checks are independently complete.</p>
        </div>
        <button type="button" onClick={() => { setEditingStory(null); setComposerOpen((current) => !current); }}
          className="rounded-lg bg-[#151515] dark:bg-white px-4 py-2.5 text-sm font-semibold text-white dark:text-[#151515]">
          {composerOpen ? 'Close composer' : 'Create story'}
        </button>
      </div>
      {feedback && <p role="status" className="text-sm text-[#16865D]">{feedback}</p>}
      {isError && <p role="alert" className="text-sm text-rose-600">
        {error instanceof Error ? error.message : 'Stories could not be loaded.'}{' '}
        <button type="button" onClick={() => void refetch()} className="underline">Retry</button>
      </p>}
      {composerOpen && (
        <AdminStoryComposer
          story={editingStory}
          canSafeguard={canSafeguard}
          onCancel={() => { setComposerOpen(false); setEditingStory(null); }}
          onSaved={(message) => {
            setFeedback(message);
            setComposerOpen(false);
            setEditingStory(null);
            void qc.invalidateQueries({ queryKey: ['admin-stories'] });
            void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
          }}
        />
      )}
      {translationPreview && (
        <div className="p-4 rounded-xl bg-white dark:bg-[#0D223D] border border-[#00BCEB] text-xs">{translationPreview}</div>
      )}
      <section aria-label="Story workflow statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          { label: 'Total stories', value: storyStats?.totalStories, action: () => { setStatusFilter('ALL'); setConsentReviewOnly(false); setPage(1); } },
          { label: 'Drafts', value: storyStats?.drafts, action: () => { setStatusFilter('DRAFT'); setConsentReviewOnly(false); setPage(1); } },
          { label: 'Pending review', value: storyStats?.pendingReview, action: () => { setStatusFilter('PENDING'); setConsentReviewOnly(false); setPage(1); } },
          { label: 'Approved', value: storyStats?.approved, action: () => { setStatusFilter('APPROVED'); setConsentReviewOnly(false); setPage(1); } },
          { label: 'Published', value: storyStats?.published, action: () => { setStatusFilter('PUBLISHED'); setConsentReviewOnly(false); setPage(1); } },
          { label: 'Requiring consent review', value: storyStats?.consentReviewRequired, action: () => { setStatusFilter('ALL'); setConsentReviewOnly(true); setPage(1); } },
        ].map((stat) => (
          <button key={stat.label} type="button" onClick={stat.action}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D223D] p-4 text-left transition-colors hover:border-[#16865D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16865D]">
            <span className="block text-xs font-medium text-slate-500">{stat.label}</span>
            <span className="mt-1 block font-mono-tabular text-2xl font-bold" aria-live="polite">
              {stat.value === undefined ? '—' : stat.value.toLocaleString()}
            </span>
          </button>
        ))}
      </section>
      <div className="flex flex-col gap-3 lg:flex-row">
        <input aria-label="Search stories" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          onKeyDown={(event) => { if (event.key === 'Escape') { setSearch(''); setPage(1); } }}
          placeholder="Search title, author, category or region"
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <select aria-label="Filter stories by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setConsentReviewOnly(false); setPage(1); }}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm">
          {['ALL', 'DRAFT', 'PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'UNPUBLISHED', 'REJECTED', 'ARCHIVED', 'WITHDRAWN'].map((status) =>
            <option key={status} value={status}>{status === 'ALL' ? 'All statuses' : status === 'PENDING' ? 'Pending review' : status.replaceAll('_', ' ')}</option>)}
        </select>
        <button type="button" aria-pressed={consentReviewOnly}
          onClick={() => { setConsentReviewOnly((current) => !current); setStatusFilter('ALL'); setPage(1); }}
          className={`rounded-lg border px-3 py-2 text-sm font-semibold ${consentReviewOnly ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200' : 'border-slate-200 dark:border-slate-700'}`}>
          {consentReviewOnly ? 'Showing consent review' : 'Consent review queue'}
        </button>
      </div>
      {isLoading && <p className="text-sm text-slate-500">Loading story submissions…</p>}
      {!isLoading && stories.length === 0 && (
        <p className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">
          {storyStats?.totalStories === 0
            ? 'No story records exist yet. Create a draft to start the editorial workflow.'
            : 'No stories match these filters. Clear the search and status filters to see all records.'}
        </p>
      )}
      <div className="space-y-4">
        {stories.map((s) => {
          const editorialNotes = notesById[s.id] || '';
          const identityChecks = identityChecksById[s.id] || {
            text: false,
            media: false,
            identifyingDetails: false,
          };
          const canRecordEditorialDecision = canModerateStories || canPublishStories;
          const statusLabel = s.status.replace(/_/g, ' ');
          const statusStyle = s.status === 'PUBLISHED'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
            : ['REJECTED', 'WITHDRAWN', 'ARCHIVED'].includes(s.status)
              ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              : ['REVISION_REQUESTED', 'UNPUBLISHED'].includes(s.status)
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                : 'bg-sky-100 text-sky-900 dark:bg-sky-950/40 dark:text-sky-300';
          const submitDisabled = busyId === s.id || editorialNotes.trim().length < 8;

          return (
            <article key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D223D] p-4 sm:p-6">
              <header className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${statusStyle}`}>{statusLabel}</span>
                    <span className="text-xs text-slate-500">{s.regionName} · {s.categoryName}</span>
                  </div>
                  <h3 className="mt-2 font-editorial text-xl font-semibold">{s.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Created by {s.authorName || `User ${s.creatorUserId}`} · {new Date(s.createdAt).toLocaleDateString()} · {s.versionCount} saved version{s.versionCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-2.5 py-1 font-semibold ${s.consentVerificationStatus === 'VERIFIED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                    Consent {s.consentVerificationStatus.toLowerCase()}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 font-semibold ${
                    s.identityTextReviewed && s.identityMediaReviewed && s.identityDetailsReviewed &&
                    s.identityProtectionReviewedAt
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}>
                    Identity {s.identityTextReviewed && s.identityMediaReviewed && s.identityDetailsReviewed &&
                      s.identityProtectionReviewedAt ? 'reviewed' : 'review required'}
                  </span>
                </div>
              </header>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{s.excerpt}</p>
              <details className="mt-3 rounded-lg bg-slate-50 dark:bg-[#071324] p-3 text-sm">
                <summary className="cursor-pointer font-semibold">Read story and review media</summary>
                <p className="mt-3 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{s.body}</p>
                {s.coverImageUrl && (
                  <figure className="mt-3">
                    <img src={s.coverImageUrl} alt={s.coverAltText || ''} className="max-h-64 rounded-lg object-cover" />
                    {s.coverAltText && <figcaption className="mt-1 text-xs text-slate-500">{s.coverAltText}</figcaption>}
                  </figure>
                )}
                {s.media.map((image, index) => (
                  <figure key={`${s.id}-${index}`} className="mt-3 inline-block mr-3 max-w-xs">
                    <img src={image.url} alt={image.altText} className="max-h-48 rounded-lg object-cover" />
                    {image.caption && <figcaption className="mt-1 text-xs text-slate-500">{image.caption}</figcaption>}
                  </figure>
                ))}
              </details>

              <section aria-label={`Safeguarding status for ${s.title}`} className="mt-4 grid gap-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/10 p-3 text-xs sm:grid-cols-2 xl:grid-cols-4">
                <p>Documented narrative consent: <strong>{s.consentStory && !s.withdrawnAt ? 'Recorded' : 'Missing or withdrawn'}</strong></p>
                <p>Consent evidence: <strong>{s.hasConsentEvidence ? 'On file' : 'Missing'}</strong></p>
                <p>Media consent: <strong>{s.media.length || s.coverImageUrl ? (s.consentMedia ? 'Recorded' : 'Missing') : 'Not applicable'}</strong></p>
                <p>Identity consent: <strong>{s.anonymousPublication || s.consentIdentity ? 'Recorded or anonymous' : 'Missing'}</strong></p>
                <p>Guardian consent: <strong>{s.isMinorSubject ? (s.guardianConsentRecorded ? 'Recorded' : 'MISSING') : 'Not applicable'}</strong></p>
                <p>Consent reference: <strong>{s.consentReference || 'Not recorded'}</strong></p>
                <p>Consent verified by: <strong>{s.consentVerifiedByName || 'Not verified'}</strong></p>
                <p>Identity review by: <strong>{s.identityProtectionReviewedByName || 'Not reviewed'}</strong></p>
                {canSafeguard && s.consentEvidenceMediaId && (
                  <button type="button" onClick={() => void openConsentEvidence(s.consentEvidenceMediaId!)}
                    className="justify-self-start font-semibold underline">Open restricted consent evidence</button>
                )}
              </section>

              {canSafeguard && (
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <section className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                    <h4 className="text-sm font-semibold">Verify documented consent</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {s.consentVerifiedByName
                        ? `Last verified by ${s.consentVerifiedByName}${s.consentVerifiedAt ? ` on ${new Date(s.consentVerifiedAt).toLocaleString()}` : ''}.`
                        : 'A safeguarding reviewer must inspect the private evidence.'}
                    </p>
                    {!s.hasConsentEvidence && <p className="mt-2 text-xs text-rose-600">Private evidence must be uploaded before verification.</p>}
                    <label className="mt-3 block text-xs font-medium">
                      Verification notes
                      <textarea aria-label={`Consent verification notes for ${s.title}`} rows={2} maxLength={2000}
                        value={consentNotesById[s.id] || ''}
                        onChange={(event) => setConsentNotesById((current) => ({ ...current, [s.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
                    </label>
                    <button type="button" disabled={busyId === s.id || !s.hasConsentEvidence || (consentNotesById[s.id] || '').trim().length < 8}
                      onClick={() => void verifyStoryConsent(s.id)}
                      className="mt-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">
                      Verify consent
                    </button>
                  </section>

                  <section className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                    <h4 className="text-sm font-semibold">Identity-protection review</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {s.identityProtectionReviewedByName
                        ? `Last reviewed by ${s.identityProtectionReviewedByName}${s.identityProtectionReviewedAt ? ` on ${new Date(s.identityProtectionReviewedAt).toLocaleString()}` : ''}.`
                        : 'Review the text, images and identifying details before publication.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                      {[
                        { key: 'text' as const, label: 'Text' },
                        { key: 'media' as const, label: 'Images and media' },
                        { key: 'identifyingDetails' as const, label: 'Identifying details' },
                      ].map((check) => (
                        <label key={check.key} className="inline-flex items-center gap-2">
                          <input type="checkbox" checked={identityChecks[check.key]}
                            onChange={(event) => setIdentityChecksById((current) => ({
                              ...current,
                              [s.id]: { ...identityChecks, [check.key]: event.target.checked },
                            }))} />
                          {check.label}
                        </label>
                      ))}
                    </div>
                    <label className="mt-3 block text-xs font-medium">
                      Review notes
                      <textarea aria-label={`Identity-protection notes for ${s.title}`} rows={2} maxLength={2000}
                        value={identityReviewNotesById[s.id] || ''}
                        onChange={(event) => setIdentityReviewNotesById((current) => ({ ...current, [s.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2" />
                    </label>
                    <button type="button" disabled={busyId === s.id || !identityChecks.text || !identityChecks.media ||
                      !identityChecks.identifyingDetails || (identityReviewNotesById[s.id] || '').trim().length < 8}
                      onClick={() => void reviewIdentityProtection(s.id)}
                      className="mt-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">
                      Record identity review
                    </button>
                  </section>
                </div>
              )}

              <details className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-xs">
                <summary className="cursor-pointer font-semibold">Editorial audit history</summary>
                <div className="mt-3 grid gap-4 md:grid-cols-3">
                  <div>
                    <h4 className="font-semibold">Status decisions</h4>
                    <ul className="mt-2 space-y-2 text-slate-500">
                      {s.reviewHistory.map((review, index) => (
                        <li key={`${s.id}-review-${index}`}>{review.reviewerName || 'Reviewer'} · {review.decision} · {new Date(review.reviewedAt).toLocaleString()}
                          {review.editorialNotes ? <span className="block whitespace-pre-wrap">{review.editorialNotes}</span> : null}
                        </li>
                      ))}
                      {s.reviewHistory.length === 0 && <li>No moderation decisions recorded.</li>}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold">Assigned editor</h4>
                    <ul className="mt-2 space-y-2 text-slate-500">
                      {s.assignments.map((assignment, index) => (
                        <li key={`${s.id}-assignment-${index}`}>{assignment.reviewerName || 'Editor'} · {new Date(assignment.assignedAt).toLocaleString()} · {assignment.assignmentReason}</li>
                      ))}
                      {s.assignments.length === 0 && <li>No editor assigned.</li>}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold">Publication events</h4>
                    <ul className="mt-2 space-y-2 text-slate-500">
                      {s.publicationHistory.map((publication, index) => (
                        <li key={`${s.id}-publication-${index}`}>{publication.publishedByName || 'Publisher'} · {publication.scheduledFor ? `Scheduled ${new Date(publication.scheduledFor).toLocaleString()}` : 'Published'} · {new Date(publication.publishedAt).toLocaleString()}</li>
                      ))}
                      {s.publicationHistory.length === 0 && <li>No publication events recorded.</li>}
                    </ul>
                  </div>
                </div>
              </details>

              {canRecordEditorialDecision && (
                <>
                  <label className="mt-4 block text-xs font-semibold">
                    Editorial decision notes <span className="font-normal text-slate-500">(required for workflow actions)</span>
                    <textarea aria-label={`Editorial decision notes for ${s.title}`} rows={2} maxLength={2000}
                      value={editorialNotes}
                      onChange={(event) => setNotesById((current) => ({ ...current, [s.id]: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] px-3 py-2 text-sm" />
                  </label>
                  {canModerateStories && <section className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                    <h4 className="text-sm font-semibold">Editor assignment</h4>
                    <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <label className="text-xs font-medium">Assign reviewer
                        <select aria-label={`Assign editor for ${s.title}`} value={reviewerById[s.id] || ''}
                          onChange={(event) => setReviewerById((current) => ({ ...current, [s.id]: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] px-3 py-2">
                          <option value="">Select an editor</option>
                          {(reviewersQuery.data?.data || []).map((reviewer) => (
                            <option key={reviewer.id} value={reviewer.id}>{reviewer.displayName || `User ${reviewer.id}`} · {reviewer.role.replace(/_/g, ' ')}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-medium">Assignment reason
                        <input aria-label={`Assignment reason for ${s.title}`} value={assignmentReasonById[s.id] || ''}
                          onChange={(event) => setAssignmentReasonById((current) => ({ ...current, [s.id]: event.target.value }))}
                          maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] px-3 py-2" />
                      </label>
                      <button type="button" disabled={busyId === s.id || !reviewerById[s.id] ||
                        (assignmentReasonById[s.id] || '').trim().length < 8}
                        onClick={() => void assignReviewer(s)}
                        className="self-end rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">
                        Assign editor
                      </button>
                    </div>
                  </section>}
                </>
              )}

              <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                {canModerateStories && !['REJECTED', 'ARCHIVED', 'WITHDRAWN'].includes(s.status) && (
                  <button type="button" onClick={() => {
                    setEditingStory({
                      id: s.id,
                      title: s.title,
                      slug: s.slug,
                      categoryId: s.categoryId,
                      regionName: s.regionName,
                      countryName: s.countryName,
                      stateRegionName: s.stateRegionName,
                      communityName: s.communityName,
                      tags: s.tags,
                      isFeatured: s.isFeatured,
                      internalEditorialNotes: s.internalEditorialNotes,
                      excerpt: s.excerpt,
                      body: s.body,
                      coverImageUrl: s.coverImageUrl,
                      coverAltText: s.coverAltText,
                      anonymousPublication: s.anonymousPublication,
                      isMinorSubject: s.isMinorSubject,
                      consentStory: s.consentStory,
                      consentMedia: s.consentMedia,
                      consentIdentity: s.consentIdentity,
                      guardianConsentRecorded: s.guardianConsentRecorded,
                      consentReference: s.consentReference,
                      consentEvidenceMediaId: s.consentEvidenceMediaId,
                      hasConsentEvidence: s.hasConsentEvidence,
                      consentExpiresAt: s.consentExpiresAt,
                      media: s.media,
                    });
                    setComposerOpen(true);
                  }} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold">
                    Edit story
                  </button>
                )}

                {canModerateStories && s.status === 'DRAFT' && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'SUBMITTED')}
                    className="rounded-lg bg-[#151515] dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-[#151515] disabled:opacity-50">
                    Submit for review
                  </button>
                )}
                {canModerateStories && s.status === 'SUBMITTED' && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'UNDER_REVIEW')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50">
                    Begin review
                  </button>
                )}
                {canModerateStories && s.status === 'UNDER_REVIEW' && (
                  <>
                    <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'APPROVED')}
                      className="rounded-lg bg-[#16865D] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50">
                      Approve
                    </button>
                    <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'REVISION_REQUESTED')}
                      className="rounded-lg border border-amber-400 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 disabled:opacity-50">
                      Request revision
                    </button>
                    <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'REJECTED')}
                      className="rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 disabled:opacity-50">
                      Reject
                    </button>
                  </>
                )}
                {canModerateStories && s.status === 'REVISION_REQUESTED' && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'RESUBMITTED')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50">
                    Record resubmission
                  </button>
                )}
                {canModerateStories && s.status === 'UNPUBLISHED' && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'RESUBMITTED')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50">
                    Resubmit for review
                  </button>
                )}
                {canRecordEditorialDecision && s.status === 'APPROVED' && canPublishStories && (
                  <>
                    <label className="text-xs font-medium">Publish at
                      <input type="datetime-local" value={scheduleTimeById[s.id] || ''}
                        onChange={(event) => setScheduleTimeById((current) => ({ ...current, [s.id]: event.target.value }))}
                        aria-label={`Schedule publication time for ${s.title}`}
                        className="mt-1 block rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071324] px-2 py-1.5" />
                    </label>
                    <button type="button" disabled={submitDisabled || !scheduleTimeById[s.id]}
                      onClick={() => moderateStory(s.id, 'SCHEDULED')}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50">
                      Schedule
                    </button>
                    <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'PUBLISHED')}
                      aria-label={`Publish approved story: ${s.title}`}
                      className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#123b5d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00BCEB] dark:text-[#071324] dark:hover:bg-cyan-300">
                      Publish Now
                    </button>
                  </>
                )}
                {canPublishStories && ['PUBLISHED', 'SCHEDULED'].includes(s.status) && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'UNPUBLISHED')}
                    className="rounded-lg border border-amber-400 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 disabled:opacity-50">
                    Unpublish
                  </button>
                )}
                {canModerateStories && ['PUBLISHED', 'SCHEDULED'].includes(s.status) && (
                  <button type="button" disabled={busyId === s.id}
                    onClick={async () => {
                      const reason = window.prompt('Reason for withdrawing consent');
                      if (!reason || reason.trim().length < 8) {
                        if (reason !== null) setFeedback('Provide at least 8 characters explaining the consent withdrawal.');
                        return;
                      }
                      setBusyId(s.id);
                      setFeedback(null);
                      try {
                        const response = await apiRequest(`/admin/stories/${s.id}/consent/withdraw`, {
                          method: 'PATCH',
                          body: JSON.stringify({ reason: reason.trim() }),
                        });
                        setFeedback(response.message);
                        await qc.invalidateQueries({ queryKey: ['admin-stories'] });
                      } catch (withdrawError) {
                        setFeedback(withdrawError instanceof Error ? withdrawError.message : 'Consent could not be withdrawn.');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 disabled:opacity-50">
                    Withdraw consent
                  </button>
                )}
                {canPublishStories && ['PUBLISHED', 'SCHEDULED', 'UNPUBLISHED', 'REJECTED', 'WITHDRAWN'].includes(s.status) && (
                  <button type="button" disabled={submitDisabled} onClick={() => moderateStory(s.id, 'ARCHIVED')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50">
                    Archive
                  </button>
                )}
                {canModerateStories && (
                  <button type="button" onClick={() => void requestTranslationDraft(s.id, 'ar')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold">
                    Draft Arabic translation
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {pagination && pagination.total > 0 && (
        <nav aria-label="Story results pagination" className="flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Showing {(pagination.page - 1) * pagination.pageSize + 1}–{Math.min(pagination.page * pagination.pageSize, pagination.total)} of {pagination.total} stories
          </p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold disabled:opacity-50">Previous</button>
            <span className="text-sm text-slate-500">Page {pagination.page} of {pagination.totalPages}</span>
            <button type="button" disabled={page >= pagination.totalPages || isLoading} onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold disabled:opacity-50">Next</button>
          </div>
        </nav>
      )}
    </div>
  );
}

const campaignCategories = [
  'Emergency Response',
  'Food Security',
  'Health & Nutrition',
  'Education',
  'Water, Sanitation & Hygiene',
  'Livelihoods',
  'Protection',
  'Other',
];

function campaignSlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 180);
}

function localCampaignTimeToIso(value: string, timeZone: string): string {
  const [date, time] = value.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = desired;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
    );
    timestamp += desired - represented;
  }
  return new Date(timestamp).toISOString();
}

function campaignTimeToInput(value: string | Date | null, timeZone: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function formatCampaignMoney(currency: string, amount: number | string) {
  const value = Number(amount || 0);
  return `${currency} ${Number.isFinite(value)
    ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0.00'}`;
}

export function AdminCampaignsPanel() {
  const { permissions, user } = useAuth();
  const canManageCampaigns = permissions.includes('admin:campaigns:manage');
  const canAssignCampaigns = permissions.includes('admin:campaigns:assign');
  const canApproveCampaigns = permissions.includes('admin:campaigns:approve');
  const canPublishCampaigns = permissions.includes('admin:campaigns:publish');
  const qc = useQueryClient();
  const [editingCampaignId, setEditingCampaignId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [category, setCategory] = useState('Emergency Response');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [beneficiaryTarget, setBeneficiaryTarget] = useState('');
  const [expectedImpact, setExpectedImpact] = useState('');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [publicationAt, setPublicationAt] = useState('');
  const [timezone, setTimezone] = useState('Africa/Juba');
  const [coverMediaId, setCoverMediaId] = useState<number | null>(null);
  const [coverAltText, setCoverAltText] = useState('');
  const [gallery, setGallery] = useState<Array<{ mediaId: number; altText: string }>>([]);
  const [imageAltText, setImageAltText] = useState('');
  const [imagePlacement, setImagePlacement] = useState<'COVER' | 'GALLERY'>('COVER');
  const [showMediaLibrary, setShowMediaLibrary] = useState(false);
  const [coordinatorId, setCoordinatorId] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('created_desc');
  const [page, setPage] = useState(1);
  const [selectedImpactCampaign, setSelectedImpactCampaign] = useState<number | null>(null);
  const [assignmentByCampaign, setAssignmentByCampaign] = useState<Record<number, string>>({});
  const [assignmentReasonByCampaign, setAssignmentReasonByCampaign] = useState<Record<number, string>>({});
  const [reviewNotesByReport, setReviewNotesByReport] = useState<Record<number, string>>({});
  const [reviewNotesByCampaign, setReviewNotesByCampaign] = useState<Record<number, string>>({});
  const [completionReasonByCampaign, setCompletionReasonByCampaign] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-[#071324]';
  const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-200';

  const queryParams = new URLSearchParams({
    q: deferredSearch,
    category: categoryFilter,
    status: statusFilter,
    sort,
    page: String(page),
    pageSize: '10',
  });
  const campaignsQuery = useQuery({
    queryKey: ['admin-campaigns', deferredSearch, categoryFilter, statusFilter, sort, page],
    queryFn: () => apiRequest<Array<{
      id: number;
      slug: string;
      title: string;
      category: string;
      summary: string;
      description: string;
      objectives: string | null;
      targetAmount: number | string;
      raisedAmount: number | string;
      currency: string;
      coverImageUrl: string | null;
      coverMediaId: number | null;
      coverAltText: string | null;
      galleryJson: string | null;
      beneficiaryTarget: number | null;
      expectedImpact: string | null;
      location: string | null;
      status: string;
      startDate: string | Date;
      endDate: string | Date;
      publicationAt: string | Date | null;
      timezone: string;
      internalNotes: string | null;
      reviewerId: number | null;
      reviewerName: string | null;
      coordinatorId: number | null;
      coordinatorName: string | null;
      financials: {
        confirmedAmount: number;
        pendingAmount: number;
        failedAmount: number;
        refundedAmount: number;
        reversedAmount: number;
        disputedAmount: number;
        unverifiedConfirmedAmount: number;
        completedRefundAmount: number;
        paymentTransactions: Array<{ status: string; amount: number; count: number }>;
      } | null;
    }>>(`/admin/campaigns?${queryParams.toString()}`),
  });
  const campaignRows = campaignsQuery.data?.data || [];
  const meta = campaignsQuery.data?.meta as {
    page?: number;
    pageSize?: number;
    total?: number;
    totalPages?: number;
    stats?: {
      totalCampaigns: number;
      activeCampaigns: number;
      pendingApproval: number;
      completedCampaigns: number;
      confirmedFundingByCurrency: Array<{ currency: string; amount: number }>;
      targetsByCurrency: Array<{ currency: string; amount: number }>;
    };
    categories?: string[];
  } | undefined;
  const stats = meta?.stats;
  const totalPages = Math.max(1, meta?.totalPages || 1);
  const coordinatorsQuery = useQuery({
    queryKey: ['admin-coordinators'],
    queryFn: () => apiRequest<Array<{ id: number; displayName: string | null; role: string; status: string; region: string | null }>>('/admin/coordinators'),
    enabled: canAssignCampaigns,
  });
  const reviewersQuery = useQuery({
    queryKey: ['admin-campaign-reviewers'],
    queryFn: () => apiRequest<Array<{ id: number; displayName: string | null; role: string }>>('/admin/campaigns/reviewers'),
    enabled: canManageCampaigns,
  });
  const mediaQuery = useQuery({
    queryKey: ['campaign-media-library'],
    queryFn: () => apiRequest<Array<{
      id: number;
      altText: string | null;
      publicUrl: string;
      mimeType: string;
      storageScope: string;
    }>>('/media/library'),
    enabled: showMediaLibrary,
  });
  const impactQuery = useQuery({
    queryKey: ['admin-campaign-impact', selectedImpactCampaign],
    queryFn: () => apiRequest<Array<{
      id: number;
      coordinatorId: number;
      coordinatorName: string | null;
      actualBeneficiariesReached: number;
      fundsUtilized: number | string;
      currency: string;
      activitiesCompleted: string;
      outcomesAchieved: string;
      evidenceMediaId: number | null;
      status: string;
      verificationNotes: string | null;
      submittedAt: string | Date;
    }>>(`/admin/campaigns/${selectedImpactCampaign}/impact-reports`),
    enabled: selectedImpactCampaign !== null,
  });

  const uploadCampaignImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const altText = imageAltText.trim();
    const letterCount = Array.from(altText)
      .filter((character) => character.toLowerCase() !== character.toUpperCase()).length;
    if (!file) return;
    if (altText.length < 10 || letterCount < 3) {
      setErrorMessage('Write a meaningful alternative description of at least 10 characters before uploading.');
      return;
    }
    if (imagePlacement === 'GALLERY' && gallery.length >= 12) {
      setErrorMessage('A campaign can include up to 12 gallery images.');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'PUBLIC_CAMPAIGN');
    formData.append('altText', altText);
    setUploading(true);
    setErrorMessage(null);
    try {
      const response = await apiRequest<{ id: number; publicUrl: string }>('/media/upload', {
        method: 'POST',
        body: formData,
      });
      if (imagePlacement === 'COVER') {
        setCoverMediaId(response.data.id);
        setCoverAltText(altText);
      } else {
        setGallery((current) => [...current, { mediaId: response.data.id, altText }]);
      }
      setImageAltText('');
      await qc.invalidateQueries({ queryKey: ['campaign-media-library'] });
    } catch (uploadError) {
      setErrorMessage(uploadError instanceof Error ? uploadError.message : 'Campaign image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const selectLibraryImage = (image: { id: number; altText: string | null }) => {
    const altText = imageAltText.trim() || image.altText || '';
    if (altText.length < 10) {
      setErrorMessage('Add a meaningful alternative description before selecting this image.');
      return;
    }
    if (imagePlacement === 'COVER') {
      setCoverMediaId(image.id);
      setCoverAltText(altText);
    } else if (gallery.length < 12 && !gallery.some((item) => item.mediaId === image.id)) {
      setGallery((current) => [...current, { mediaId: image.id, altText }]);
    }
    setErrorMessage(null);
  };

  const resetComposer = () => {
    setEditingCampaignId(null);
    setTitle('');
    setSlug('');
    setSlugEdited(false);
    setCategory('Emergency Response');
    setSummary('');
    setDescription('');
    setObjectives('');
    setTargetAmount('');
    setCurrency('USD');
    setBeneficiaryTarget('');
    setExpectedImpact('');
    setLocation('');
    setStartDate('');
    setEndDate('');
    setPublicationAt('');
    setTimezone('Africa/Juba');
    setCoverMediaId(null);
    setCoverAltText('');
    setGallery([]);
    setImageAltText('');
    setCoordinatorId('');
    setAssignmentReason('');
    setReviewerId('');
    setInternalNotes('');
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setErrorMessage(null);
    try {
      const payload = {
        title,
        slug: slug || campaignSlug(title),
        category,
        summary,
        description,
        objectives,
        targetAmount: Number(targetAmount),
        currency,
        beneficiaryTarget: Number(beneficiaryTarget),
        expectedImpact,
        location,
        ...(coverMediaId ? { coverMediaId, coverAltText } : {}),
        gallery,
        startDate: localCampaignTimeToIso(startDate, timezone),
        endDate: localCampaignTimeToIso(endDate, timezone),
        ...(publicationAt ? { publicationAt: localCampaignTimeToIso(publicationAt, timezone) } : {}),
        timezone,
        ...(!editingCampaignId && coordinatorId
          ? { coordinatorId: Number(coordinatorId), assignmentReason: assignmentReason.trim() }
          : {}),
        ...(reviewerId ? { reviewerId: Number(reviewerId) } : {}),
        internalNotes: internalNotes.trim(),
      };
      const response = editingCampaignId
        ? await apiRequest(`/admin/campaigns/${editingCampaignId}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await apiRequest('/admin/campaigns', { method: 'POST', body: JSON.stringify(payload) });
      setMessage(response.message);
      resetComposer();
      await qc.invalidateQueries({ queryKey: ['admin-campaigns'] });
    } catch (submitError) {
      setErrorMessage(submitError instanceof Error ? submitError.message : 'Campaign draft could not be saved.');
    }
  };

  const editCampaignDraft = (campaign: (typeof campaignRows)[number]) => {
    if (campaign.status !== 'DRAFT') return;
    try {
      const parsedGallery = campaign.galleryJson ? JSON.parse(campaign.galleryJson) as Array<{
        mediaId: number;
        altText: string;
      }> : [];
      if (!Array.isArray(parsedGallery) || parsedGallery.some((image) =>
        !Number.isSafeInteger(image.mediaId) || typeof image.altText !== 'string')) {
        throw new Error('Campaign gallery data is invalid.');
      }
      setEditingCampaignId(campaign.id);
      setTitle(campaign.title);
      setSlug(campaign.slug);
      setSlugEdited(true);
      setCategory(campaign.category);
      setSummary(campaign.summary);
      setDescription(campaign.description);
      setObjectives(campaign.objectives || '');
      setTargetAmount(String(campaign.targetAmount));
      setCurrency(campaign.currency);
      setBeneficiaryTarget(campaign.beneficiaryTarget ? String(campaign.beneficiaryTarget) : '');
      setExpectedImpact(campaign.expectedImpact || '');
      setLocation(campaign.location || '');
      setTimezone(campaign.timezone || 'Africa/Juba');
      setStartDate(campaignTimeToInput(campaign.startDate, campaign.timezone || 'UTC'));
      setEndDate(campaignTimeToInput(campaign.endDate, campaign.timezone || 'UTC'));
      setPublicationAt(campaignTimeToInput(campaign.publicationAt, campaign.timezone || 'UTC'));
      setCoverMediaId(campaign.coverMediaId);
      setCoverAltText(campaign.coverAltText || '');
      setGallery(parsedGallery);
      setReviewerId(campaign.reviewerId ? String(campaign.reviewerId) : '');
      setInternalNotes(campaign.internalNotes || '');
      setCoordinatorId('');
      setAssignmentReason('');
      setErrorMessage(null);
      setMessage(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (editError) {
      setErrorMessage(editError instanceof Error ? editError.message : 'Campaign draft could not be loaded for editing.');
    }
  };

  const campaignAction = async (
    campaignId: number,
    status: string,
    extra: Record<string, unknown> = {},
  ) => {
    setBusyId(campaignId);
    setMessage(null);
    setErrorMessage(null);
    try {
      const response = await apiRequest(`/admin/campaigns/${campaignId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...extra }),
      });
      setMessage(response.message);
      if (status === 'APPROVED' || status === 'DRAFT') {
        setReviewNotesByCampaign((current) => ({ ...current, [campaignId]: '' }));
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-campaigns'] }),
        qc.invalidateQueries({ queryKey: ['admin-campaign-impact', campaignId] }),
        qc.invalidateQueries({ queryKey: ['public-campaigns'] }),
        qc.invalidateQueries({ queryKey: ['public-campaign-detail'] }),
        qc.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (actionError) {
      setErrorMessage(actionError instanceof Error ? actionError.message : 'Campaign action could not be completed.');
    } finally {
      setBusyId(null);
    }
  };

  const assignCampaignCoordinator = async (campaignId: number, currentCoordinatorId: number | null) => {
    const selectedCoordinator = Number(assignmentByCampaign[campaignId]);
    const reason = (assignmentReasonByCampaign[campaignId] || '').trim();
    if (!selectedCoordinator || selectedCoordinator === currentCoordinatorId || reason.length < 8) {
      setErrorMessage('Select a different active coordinator and enter at least 8 characters explaining the assignment.');
      return;
    }
    setBusyId(campaignId);
    setMessage(null);
    setErrorMessage(null);
    try {
      const response = await apiRequest(`/admin/campaigns/${campaignId}/assign-coordinator`, {
        method: 'PATCH',
        body: JSON.stringify({ coordinatorId: selectedCoordinator, assignmentReason: reason }),
      });
      setMessage(response.message);
      setAssignmentReasonByCampaign((current) => ({ ...current, [campaignId]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-campaigns'] });
    } catch (actionError) {
      setErrorMessage(actionError instanceof Error ? actionError.message : 'Coordinator assignment could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const reviewImpactReport = async (campaignId: number, reportId: number, decision: string) => {
    const notes = (reviewNotesByReport[reportId] || '').trim();
    if (notes.length < 10) {
      setErrorMessage('Enter at least 10 characters of verification feedback before recording a decision.');
      return;
    }
    setBusyId(reportId);
    setErrorMessage(null);
    setMessage(null);
    try {
      const response = await apiRequest(`/admin/campaigns/${campaignId}/impact-reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, notes }),
      });
      setMessage(response.message);
      await qc.invalidateQueries({ queryKey: ['admin-campaign-impact', campaignId] });
    } catch (reviewError) {
      setErrorMessage(reviewError instanceof Error ? reviewError.message : 'Impact report decision could not be saved.');
    } finally {
      setBusyId(null);
    }
  };

  const openCampaignEvidence = async (mediaId: number) => {
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setErrorMessage('Allow pop-ups to open private campaign evidence.');
      return;
    }
    viewer.opener = null;
    try {
      const response = await apiRequest<{ signedUrl: string }>(`/media/private/${mediaId}/signed-url`);
      viewer.location.href = response.data.signedUrl;
    } catch (openError) {
      viewer.close();
      setErrorMessage(openError instanceof Error ? openError.message : 'Private campaign evidence could not be opened.');
    }
  };

  const openCampaignPreview = (mediaId: number | null, legacyUrl: string | null) =>
    mediaId ? `/api/v1/media/campaign-preview/${mediaId}` : legacyUrl || '';

  return (
    <div className="hb-admin-campaigns hb-admin-browser space-y-6">
      {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{message}</p>}
      {errorMessage && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{errorMessage}</p>}

      <section aria-label="Campaign performance" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          { label: 'Total campaigns', value: stats?.totalCampaigns },
          { label: 'Active campaigns', value: stats?.activeCampaigns },
          { label: 'Pending approval', value: stats?.pendingApproval },
          { label: 'Completed campaigns', value: stats?.completedCampaigns },
          { label: 'Confirmed funding', value: stats?.confirmedFundingByCurrency },
          { label: 'Fundraising targets', value: stats?.targetsByCurrency },
        ].map((item) => (
          <article key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D]">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
            <div className="mt-2 font-mono-tabular text-xl font-semibold">
              {Array.isArray(item.value)
                ? item.value.length
                  ? item.value.map((entry) => (
                    <p key={entry.currency} className="text-base">{formatCampaignMoney(entry.currency, entry.amount)}</p>
                  ))
                  : '—'
                : item.value === undefined
                  ? '…'
                  : Number(item.value).toLocaleString()}
            </div>
          </article>
        ))}
      </section>

      {canManageCampaigns && (
        <form onSubmit={handleCreate} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#16865D]">Campaign workspace</p>
            <h2 className="mt-1 font-editorial text-2xl font-semibold">
              {editingCampaignId ? 'Edit campaign draft' : 'Create campaign draft'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">Drafts stay private until independently reviewed and published.</p>
          </div>

          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
            <legend className="px-2 text-sm font-semibold">Basic information</legend>
            <label className={`${labelClass} sm:col-span-2`}>Campaign title <span className="text-rose-600">Required</span>
              <input required minLength={6} maxLength={180} value={title} onChange={(event) => {
                const nextTitle = event.target.value;
                setTitle(nextTitle);
                if (!slugEdited) setSlug(campaignSlug(nextTitle));
              }} className={fieldClass} />
            </label>
            <label className={labelClass}>URL slug <span className="text-slate-500">Editable</span>
              <input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={180} value={slug}
                onChange={(event) => { setSlugEdited(true); setSlug(campaignSlug(event.target.value)); }} className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-slate-500">/campaigns/{slug || 'campaign-title'}</span>
            </label>
            <label className={labelClass}>Category <span className="text-rose-600">Required</span>
              <select required value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass}>
                {campaignCategories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className={`${labelClass} sm:col-span-2`}>Short description <span className="text-rose-600">Required · 20–500 characters</span>
              <textarea required minLength={20} maxLength={500} rows={2} value={summary} onChange={(event) => setSummary(event.target.value)} className={fieldClass} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>Full campaign description <span className="text-rose-600">Required · 50–10,000 characters</span>
              <textarea required minLength={50} maxLength={10000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>Campaign objectives <span className="text-rose-600">Required</span>
              <textarea required minLength={20} maxLength={5000} rows={3} value={objectives} onChange={(event) => setObjectives(event.target.value)} className={fieldClass} />
            </label>
          </fieldset>

          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="px-2 text-sm font-semibold">Funding and impact goals</legend>
            <label className={labelClass}>Fundraising target <span className="text-rose-600">Required</span>
              <input required type="number" min="0.01" max="999999999999.99" step="0.01" value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>Currency <span className="text-rose-600">Required</span>
              <select value={currency} onChange={(event) => setCurrency(event.target.value)} className={fieldClass}>
                <option value="ETB">ETB — Ethiopian Birr</option>
                <option value="USD">USD — US Dollar</option>
                <option value="SSP">SSP — South Sudanese Pound</option>
                <option value="KES">KES — Kenyan Shilling</option>
                <option value="UGX">UGX — Ugandan Shilling</option>
              </select>
            </label>
            <label className={labelClass}>Intended beneficiaries <span className="text-rose-600">Required</span>
              <input required type="number" min="1" max="10000000" step="1" value={beneficiaryTarget} onChange={(event) => setBeneficiaryTarget(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>Campaign location <span className="text-rose-600">Required</span>
              <input required minLength={2} maxLength={180} value={location} onChange={(event) => setLocation(event.target.value)} className={fieldClass} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>Expected impact <span className="text-rose-600">Required</span>
              <textarea required minLength={20} maxLength={4000} rows={2} value={expectedImpact} onChange={(event) => setExpectedImpact(event.target.value)} className={fieldClass} />
            </label>
          </fieldset>

          <fieldset className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <legend className="px-2 text-sm font-semibold">Campaign media</legend>
            <p className="text-xs text-slate-500">Upload campaign images or choose from the media library. Cover images require meaningful alternative text.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Image role
                <select value={imagePlacement} onChange={(event) => setImagePlacement(event.target.value as 'COVER' | 'GALLERY')} className={fieldClass}>
                  <option value="COVER">Cover image</option>
                  <option value="GALLERY">Gallery image</option>
                </select>
              </label>
              <label className={labelClass}>Alternative text <span className="text-rose-600">Required · 10+ characters</span>
                <input required minLength={10} maxLength={255} value={imageAltText} onChange={(event) => setImageAltText(event.target.value)} className={fieldClass} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="hb-campaign-upload-control inline-flex cursor-pointer items-center rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white dark:bg-[#00BCEB] dark:text-[#071324]">
                {uploading ? 'Uploading…' : 'Upload image'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(event) => void uploadCampaignImage(event)} disabled={uploading} />
              </label>
              <button type="button" onClick={() => setShowMediaLibrary((current) => !current)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">
                {showMediaLibrary ? 'Hide media library' : 'Browse media library'}
              </button>
            </div>
            {(coverMediaId || gallery.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {coverMediaId && <figure className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                  <img src={`/api/v1/media/campaign-preview/${coverMediaId}`} alt={coverAltText} className="h-36 w-full object-cover" />
                  <figcaption className="p-2 text-xs"><strong>Cover:</strong> {coverAltText}</figcaption>
                </figure>}
                {gallery.map((image, index) => <figure key={image.mediaId} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                  <img src={`/api/v1/media/campaign-preview/${image.mediaId}`} alt={image.altText} className="h-36 w-full object-cover" />
                  <figcaption className="flex items-start justify-between gap-2 p-2 text-xs">
                    <span>Gallery image {index + 1}: {image.altText}</span>
                    <button type="button" aria-label={`Remove gallery image ${index + 1}`} onClick={() => setGallery((current) => current.filter((item) => item.mediaId !== image.mediaId))} className="font-semibold text-rose-600">Remove</button>
                  </figcaption>
                </figure>)}
              </div>
            )}
            {showMediaLibrary && <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/40">
              {mediaQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading campaign media…</p>}
              {mediaQuery.isError && <p role="alert" className="text-sm text-rose-600">Campaign media library could not be loaded.</p>}
              {!mediaQuery.isLoading && !mediaQuery.isError && !(mediaQuery.data?.data.length) && <p className="text-sm text-slate-500">No previously uploaded campaign media is available.</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(mediaQuery.data?.data || []).map((image) => (
                  <button type="button" key={image.id} onClick={() => selectLibraryImage(image)} className="overflow-hidden rounded-lg border border-slate-200 bg-white text-left dark:border-slate-700 dark:bg-[#0D223D]">
                    <img src={`/api/v1/media/campaign-preview/${image.id}`} alt={image.altText || ''} className="h-28 w-full object-cover" />
                    <span className="block p-2 text-xs">{image.altText || 'Description needed'}</span>
                  </button>
                ))}
              </div>
            </div>}
          </fieldset>

          <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="px-2 text-sm font-semibold">Schedule and accountability</legend>
            <label className={labelClass}>Start date and time <span className="text-rose-600">Required</span>
              <input required type="datetime-local" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>End date and time <span className="text-rose-600">Required</span>
              <input required type="datetime-local" min={startDate || undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>Publication date <span className="text-slate-500">Optional</span>
              <input type="datetime-local" min={startDate || undefined} value={publicationAt} onChange={(event) => setPublicationAt(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>Campaign time zone <span className="text-rose-600">Required</span>
              <input required value={timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="Africa/Juba" className={fieldClass} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Use an IANA zone, e.g. Africa/Juba or Africa/Addis_Ababa.</span>
            </label>
            {!editingCampaignId && <label className={labelClass}>Responsible coordinator <span className="text-slate-500">Optional for drafts</span>
              <select value={coordinatorId} onChange={(event) => setCoordinatorId(event.target.value)} className={fieldClass}>
                <option value="">Unassigned</option>
                {(coordinatorsQuery.data?.data || []).map((item) => <option key={item.id} value={item.id}>{item.displayName || `Coordinator ${item.id}`}</option>)}
              </select>
            </label>}
            {!editingCampaignId && coordinatorId && <label className={labelClass}>Assignment reason <span className="text-rose-600">Required</span>
              <input required minLength={8} maxLength={1500} value={assignmentReason} onChange={(event) => setAssignmentReason(event.target.value)} className={fieldClass} />
            </label>}
            <label className={labelClass}>Assigned reviewer <span className="text-slate-500">Optional for drafts; required for review</span>
              <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} className={fieldClass}>
                <option value="">Select reviewer</option>
                {(reviewersQuery.data?.data || []).map((item) => <option key={item.id} value={item.id}>{item.displayName || `Reviewer ${item.id}`} · {item.role.replaceAll('_', ' ')}</option>)}
              </select>
            </label>
            <label className={`${labelClass} sm:col-span-2 lg:col-span-3`}>Internal notes <span className="text-slate-500">Optional · never public</span>
              <textarea maxLength={4000} rows={2} value={internalNotes} onChange={(event) => setInternalNotes(event.target.value)} className={fieldClass} />
            </label>
          </fieldset>
          <div className="flex flex-wrap justify-end gap-3">
            {editingCampaignId && <button type="button" onClick={resetComposer} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel editing</button>}
            <button type="submit" disabled={uploading} className="rounded-lg bg-[#0B1F3A] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 dark:bg-[#00BCEB] dark:text-[#071324]">
              {editingCampaignId ? 'Save draft changes' : 'Save campaign draft'}
            </button>
          </div>
        </form>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold">Campaign Management</h2>
          <p className="mt-1 text-sm text-slate-500">Funding shown here is independently verified, net of completed refunds. Currency totals are kept separate.</p>
        </div>
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D] sm:grid-cols-2 lg:grid-cols-4">
          <label className={labelClass}>Search campaigns
            <input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Title, category, location…" className={fieldClass} />
          </label>
          <label className={labelClass}>Category
            <select value={categoryFilter} onChange={(event) => { setPage(1); setCategoryFilter(event.target.value); }} className={fieldClass}>
              <option value="">All categories</option>
              {(meta?.categories || []).map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className={labelClass}>Status
            <select value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }} className={fieldClass}>
              <option value="">All statuses</option>
              {['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'ARCHIVED'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
          <label className={labelClass}>Sort by
            <select value={sort} onChange={(event) => { setPage(1); setSort(event.target.value); }} className={fieldClass}>
              <option value="created_desc">Recently updated</option>
              <option value="title_asc">Title A–Z</option>
              <option value="target_desc">Largest target</option>
              <option value="raised_desc">Confirmed funding</option>
              <option value="start_asc">Start date</option>
              <option value="end_asc">End date</option>
            </select>
          </label>
        </div>
        {campaignsQuery.isError && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Campaigns could not be loaded. {campaignsQuery.error instanceof Error ? campaignsQuery.error.message : ''} <button type="button" onClick={() => void campaignsQuery.refetch()} className="ml-2 underline">Retry</button></div>}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D223D]">
          <div role="region" aria-label="Campaign register table; scroll horizontally to view all columns" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <caption className="sr-only">Campaign target, verified donations, progress, beneficiary target, dates, status and actions</caption>
              <thead className="bg-[#F7F9FC] text-xs text-[#748196] dark:bg-[#071324]">
                <tr>
                  <th scope="col" className="px-4 py-3">Campaign</th>
                  <th scope="col" className="px-4 py-3 text-right">Confirmed / target</th>
                  <th scope="col" className="px-4 py-3">Progress</th>
                  <th scope="col" className="px-4 py-3">Beneficiaries</th>
                  <th scope="col" className="px-4 py-3">Status & dates</th>
                  <th scope="col" className="px-4 py-3">Coordination</th>
                  <th scope="col" className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {campaignsQuery.isLoading && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Loading campaign records…</td></tr>}
                {!campaignsQuery.isLoading && !campaignRows.length && <tr><td colSpan={7} className="px-4 py-10 text-center">
                  <p className="font-semibold">No campaigns match these filters</p>
                  <p className="mt-1 text-sm text-slate-500">Create a draft or adjust the search and filters.</p>
                </td></tr>}
                {campaignRows.map((campaign) => {
                  const target = Number(campaign.targetAmount) || 0;
                  const raised = Number(campaign.raisedAmount) || 0;
                  const progress = target > 0 ? Math.min(100, Math.max(0, raised / target * 100)) : 0;
                  const imagePreview = openCampaignPreview(campaign.coverMediaId, campaign.coverImageUrl);
                  const dates = new Intl.DateTimeFormat(undefined, { timeZone: campaign.timezone || 'UTC', dateStyle: 'medium' });
                  const finance = campaign.financials;
                  return <React.Fragment key={campaign.id}>
                    <tr className="align-top">
                      <td className="px-4 py-4">
                        <div className="flex min-w-[210px] gap-3">
                          {imagePreview
                            ? <img src={imagePreview} alt={campaign.coverAltText || ''} className="h-14 w-20 rounded-lg bg-slate-100 object-cover" />
                            : <div aria-hidden="true" className="h-14 w-20 rounded-lg bg-slate-100 dark:bg-slate-800" />}
                          <div>
                            <p className="font-semibold">{campaign.title}</p>
                            <p className="mt-1 text-xs text-slate-500">{campaign.category} · {campaign.location || 'Location not set'}</p>
                            <p className="mt-1 text-xs text-slate-500">/campaigns/{campaign.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right font-mono-tabular">
                        <p className="font-semibold">{formatCampaignMoney(campaign.currency, raised)}</p>
                        <p className="mt-1 text-xs text-slate-500">Target {formatCampaignMoney(campaign.currency, target)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <progress aria-label={`${campaign.title} fundraising progress`} value={progress} max={100} className="h-2 w-28 accent-emerald-600" />
                        <p className="mt-1 text-xs text-slate-500">{progress.toFixed(1)}%</p>
                      </td>
                      <td className="px-4 py-4 font-mono-tabular">{campaign.beneficiaryTarget?.toLocaleString() || '—'}</td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${campaign.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : campaign.status === 'PENDING_APPROVAL' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{campaign.status.replaceAll('_', ' ')}</span>
                        <p className="mt-2 text-xs text-slate-500">Start {dates.format(new Date(campaign.startDate))}</p>
                        <p className="text-xs text-slate-500">End {dates.format(new Date(campaign.endDate))}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-xs font-semibold">{campaign.coordinatorName || 'Unassigned coordinator'}</p>
                        <p className="mt-1 text-xs text-slate-500">Reviewer: {campaign.reviewerName || 'Unassigned'}</p>
                        {canAssignCampaigns && campaign.status !== 'ARCHIVED' && <div className="mt-2 flex min-w-[180px] flex-col gap-1.5">
                          <select aria-label={`Coordinator for ${campaign.title}`} value={assignmentByCampaign[campaign.id] ?? ''}
                            onChange={(event) => setAssignmentByCampaign((current) => ({ ...current, [campaign.id]: event.target.value }))}
                            className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-[#071324]">
                            <option value="">Select coordinator</option>
                            {(coordinatorsQuery.data?.data || []).map((item) => <option key={item.id} value={item.id}>{item.displayName || `Coordinator ${item.id}`}</option>)}
                          </select>
                          <input aria-label={`Assignment reason for ${campaign.title}`} value={assignmentReasonByCampaign[campaign.id] || ''}
                            onChange={(event) => setAssignmentReasonByCampaign((current) => ({ ...current, [campaign.id]: event.target.value }))}
                            placeholder="Assignment reason (8+ chars)" className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-[#071324]" />
                          <button type="button" disabled={busyId === campaign.id || !assignmentByCampaign[campaign.id] || Number(assignmentByCampaign[campaign.id]) === campaign.coordinatorId || (assignmentReasonByCampaign[campaign.id] || '').trim().length < 8}
                            onClick={() => void assignCampaignCoordinator(campaign.id, campaign.coordinatorId)} className="text-left text-xs font-semibold text-[#123F69] disabled:opacity-50 dark:text-[#00BCEB]">Assign / reassign</button>
                        </div>}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex min-w-[160px] flex-col items-start gap-2">
                          {canManageCampaigns && campaign.status === 'DRAFT' && <button type="button" disabled={busyId === campaign.id} onClick={() => editCampaignDraft(campaign)} className="text-xs font-semibold text-[#123F69] disabled:opacity-50 dark:text-[#00BCEB]">Edit draft</button>}
                          {canManageCampaigns && campaign.status === 'DRAFT' && <button type="button" disabled={busyId === campaign.id} onClick={() => void campaignAction(campaign.id, 'PENDING_APPROVAL')} className="text-xs font-semibold text-[#123F69] disabled:opacity-50 dark:text-[#00BCEB]">Submit for approval</button>}
                          {canApproveCampaigns && campaign.status === 'PENDING_APPROVAL' && campaign.reviewerId === user?.id && <>
                            <label className="w-full text-xs font-medium text-slate-600 dark:text-slate-300">Independent review notes (minimum 10 characters)
                              <textarea rows={2} value={reviewNotesByCampaign[campaign.id] || ''}
                                onChange={(event) => setReviewNotesByCampaign((current) => ({ ...current, [campaign.id]: event.target.value }))}
                                placeholder="Record the review decision and any required changes"
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#071324]" />
                            </label>
                            <button type="button" disabled={busyId === campaign.id || (reviewNotesByCampaign[campaign.id] || '').trim().length < 10}
                              onClick={() => window.confirm(`Approve “${campaign.title}” for publication?`) && void campaignAction(campaign.id, 'APPROVED', { reviewNotes: (reviewNotesByCampaign[campaign.id] || '').trim() })}
                              className="text-xs font-semibold text-emerald-700 disabled:opacity-50 dark:text-emerald-300">Approve campaign</button>
                            <button type="button" disabled={busyId === campaign.id || (reviewNotesByCampaign[campaign.id] || '').trim().length < 10}
                              onClick={() => window.confirm(`Return “${campaign.title}” to draft for revision?`) && void campaignAction(campaign.id, 'DRAFT', { reviewNotes: (reviewNotesByCampaign[campaign.id] || '').trim() })}
                              className="text-xs font-semibold text-amber-700 disabled:opacity-50 dark:text-amber-300">Request revision</button>
                          </>}
                          {canPublishCampaigns && campaign.status === 'APPROVED' && <>
                            <button type="button" disabled={busyId === campaign.id}
                              onClick={() => window.confirm(`Publish “${campaign.title}” to the public campaign listing? If its start or publication date is in the future, the system will schedule it automatically.`) && void campaignAction(campaign.id, 'ACTIVE')}
                              className="text-xs font-semibold text-emerald-700 disabled:opacity-50 dark:text-emerald-300">Publish campaign</button>
                            <p className="text-[11px] leading-4 text-slate-500">Future start dates are scheduled automatically.</p>
                          </>}
                          {canManageCampaigns && campaign.status === 'ACTIVE' && <>
                            <a href={`/campaigns/${campaign.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#123F69] underline dark:text-[#00BCEB]">View public campaign</a>
                            <button type="button" disabled={busyId === campaign.id} onClick={() => window.confirm(`Pause public activity for “${campaign.title}”?`) && void campaignAction(campaign.id, 'PAUSED')} className="text-xs font-semibold text-[#123F69] disabled:opacity-50 dark:text-[#00BCEB]">Pause</button>
                            <input aria-label={`Completion rationale for ${campaign.title}`} value={completionReasonByCampaign[campaign.id] || ''}
                              onChange={(event) => setCompletionReasonByCampaign((current) => ({ ...current, [campaign.id]: event.target.value }))}
                              placeholder="Completion rationale (20+ chars)" className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#071324]" />
                            <button type="button" disabled={busyId === campaign.id || (completionReasonByCampaign[campaign.id] || '').trim().length < 20}
                              onClick={() => void campaignAction(campaign.id, 'COMPLETED', { completionReason: completionReasonByCampaign[campaign.id] })}
                              className="text-xs font-semibold text-emerald-700 disabled:opacity-50 dark:text-emerald-300">Complete campaign</button>
                            <button type="button" disabled={busyId === campaign.id} onClick={() => window.confirm(`Cancel "${campaign.title}"? This will stop public fundraising.`) && void campaignAction(campaign.id, 'CANCELLED')} className="text-xs font-semibold text-rose-700 disabled:opacity-50 dark:text-rose-300">Cancel</button>
                          </>}
                          {canPublishCampaigns && campaign.status === 'PAUSED' && <button type="button" disabled={busyId === campaign.id} onClick={() => window.confirm(`Resume “${campaign.title}” on the public campaign listing?`) && void campaignAction(campaign.id, 'ACTIVE')} className="text-xs font-semibold text-emerald-700 disabled:opacity-50 dark:text-emerald-300">Resume campaign</button>}
                          {canManageCampaigns && campaign.status === 'SCHEDULED' && <button type="button" disabled={busyId === campaign.id} onClick={() => window.confirm(`Cancel the scheduled publication for "${campaign.title}"?`) && void campaignAction(campaign.id, 'CANCELLED')} className="text-xs font-semibold text-rose-700 disabled:opacity-50 dark:text-rose-300">Cancel schedule</button>}
                          {canManageCampaigns && ['COMPLETED', 'CANCELLED'].includes(campaign.status) && <button type="button" disabled={busyId === campaign.id} onClick={() => void campaignAction(campaign.id, 'ARCHIVED')} className="text-xs font-semibold text-slate-600 disabled:opacity-50 dark:text-slate-300">Archive</button>}
                          <button type="button" aria-expanded={selectedImpactCampaign === campaign.id} onClick={() => setSelectedImpactCampaign((current) => current === campaign.id ? null : campaign.id)} className="text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">
                            {selectedImpactCampaign === campaign.id ? 'Hide impact reports' : 'Impact & finance'}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {selectedImpactCampaign === campaign.id && <tr>
                      <td colSpan={7} className="bg-slate-50 px-4 py-5 dark:bg-slate-900/30">
                        <div className="grid gap-5 lg:grid-cols-[minmax(240px,.75fr)_minmax(0,1.25fr)]">
                          <section>
                            <h3 className="font-semibold">Donation transparency · {campaign.currency}</h3>
                            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                              <dt>Confirmed, net of refunds</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.confirmedAmount || 0)}</dd>
                              <dt>Pending donations</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.pendingAmount || 0)}</dd>
                              <dt>Failed donations</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.failedAmount || 0)}</dd>
                              <dt>Refunded donations</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.refundedAmount || 0)}</dd>
                              <dt>Completed refunds</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.completedRefundAmount || 0)}</dd>
                              <dt>Reversed donations</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.reversedAmount || 0)}</dd>
                              <dt>Disputed donations</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.disputedAmount || 0)}</dd>
                              <dt>Unverified confirmed records excluded</dt><dd className="text-right font-mono-tabular">{formatCampaignMoney(campaign.currency, finance?.unverifiedConfirmedAmount || 0)}</dd>
                            </dl>
                            <p className="mt-3 text-xs text-slate-500">Totals use unique donation records confirmed by verified bank-transfer evidence or a trusted verified payment transaction. No campaign screen can directly change confirmed amounts.</p>
                            {!!finance?.paymentTransactions.length && <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                              <h4 className="text-xs font-semibold">Payment transactions</h4>
                              {finance.paymentTransactions.map((transaction) => <p key={transaction.status} className="mt-1 text-xs">{transaction.status}: {transaction.count} · {formatCampaignMoney(campaign.currency, transaction.amount)}</p>)}
                            </div>}
                          </section>
                          <section>
                            <h3 className="font-semibold">Coordinator impact reports</h3>
                            {impactQuery.isLoading && <p role="status" className="mt-2 text-sm text-slate-500">Loading impact reports…</p>}
                            {impactQuery.isError && <p role="alert" className="mt-2 text-sm text-rose-600">Impact reports could not be loaded. <button type="button" onClick={() => void impactQuery.refetch()} className="underline">Retry</button></p>}
                            {!impactQuery.isLoading && !impactQuery.isError && !(impactQuery.data?.data.length) && <p className="mt-2 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">No coordinator impact reports have been submitted.</p>}
                            <div className="mt-3 space-y-3">
                              {(impactQuery.data?.data || []).map((report) => <article key={report.id} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-[#0D223D]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-semibold">{report.coordinatorName || `Coordinator ${report.coordinatorId}`} · {new Date(report.submittedAt).toLocaleDateString()}</p>
                                  <span className="rounded-full bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">{report.status.replaceAll('_', ' ')}</span>
                                </div>
                                <p className="mt-2 text-sm">Beneficiaries reached: {report.actualBeneficiariesReached.toLocaleString()} · Funds utilized: {formatCampaignMoney(report.currency, report.fundsUtilized)}</p>
                                <p className="mt-2 whitespace-pre-wrap text-sm"><strong>Activities:</strong> {report.activitiesCompleted}</p>
                                <p className="mt-2 whitespace-pre-wrap text-sm"><strong>Outcomes:</strong> {report.outcomesAchieved}</p>
                                {report.evidenceMediaId && <button type="button" onClick={() => void openCampaignEvidence(report.evidenceMediaId!)} className="mt-2 text-xs font-semibold text-[#123F69] underline dark:text-[#00BCEB]">Open private supporting evidence</button>}
                                {report.verificationNotes && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Reviewer notes: {report.verificationNotes}</p>}
                                {canApproveCampaigns && campaign.reviewerId === user?.id && report.status === 'PENDING_REVIEW' && <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                                  <label className={`${labelClass} text-xs`}>Verification notes <span className="text-rose-600">Required</span>
                                    <textarea minLength={10} maxLength={2000} rows={2} value={reviewNotesByReport[report.id] || ''} onChange={(event) => setReviewNotesByReport((current) => ({ ...current, [report.id]: event.target.value }))} className={fieldClass} />
                                  </label>
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    <button type="button" disabled={busyId === report.id || (reviewNotesByReport[report.id] || '').trim().length < 10} onClick={() => void reviewImpactReport(campaign.id, report.id, 'VERIFIED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Verify report</button>
                                    <button type="button" disabled={busyId === report.id || (reviewNotesByReport[report.id] || '').trim().length < 10} onClick={() => void reviewImpactReport(campaign.id, report.id, 'REVISION_REQUESTED')} className="rounded-lg border border-amber-500 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-50 dark:text-amber-200">Request revision</button>
                                  </div>
                                </div>}
                              </article>)}
                            </div>
                          </section>
                        </div>
                      </td>
                    </tr>}
                  </React.Fragment>;
                })}
              </tbody>
            </table>
          </div>
          {campaignRows.length > 0 && <nav aria-label="Campaign pagination" className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
            <span className="text-slate-500">{meta?.total || 0} campaigns · page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1 || campaignsQuery.isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50 dark:border-slate-700">Previous</button>
              <button type="button" disabled={page >= totalPages || campaignsQuery.isLoading} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50 dark:border-slate-700">Next</button>
            </div>
          </nav>}
        </div>
      </section>
    </div>
  );
}

export function AdminOutreachAndNewsPanel({ publishingOnly = false }: { publishingOnly?: boolean }) {
  const { permissions } = useAuth();
  const canManageOutreach = permissions.includes('admin:outreach:manage');
  const canManageAssistance = permissions.includes('admin:assistance:manage');
  const canManageNews = permissions.includes('admin:news:manage');
  const canPublishNews = permissions.includes('admin:news:publish');
  const canCreateAnnouncements = permissions.includes('admin:announcements:manage');
  const qc = useQueryClient();
  const [articleTitle, setArticleTitle] = useState('');
  const [articleSummary, setArticleSummary] = useState('');
  const [articleBody, setArticleBody] = useState('');
  const [articleCategoryId, setArticleCategoryId] = useState('');
  const [articleCoverImageUrl, setArticleCoverImageUrl] = useState('');
  const [articleEdits, setArticleEdits] = useState<Record<number, {
    title: string; summary: string; body: string; categoryId: string; coverImageUrl: string;
  }>>({});
  const [articleNotes, setArticleNotes] = useState<Record<number, string>>({});
  const [assistanceNotes, setAssistanceNotes] = useState<Record<number, string>>({});
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [announcementAudience, setAnnouncementAudience] = useState('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: assistData, isLoading: assistanceLoading, isError: assistanceError } = useQuery({
    queryKey: ['admin-assistance'],
    queryFn: () =>
      apiRequest<Array<{
        id: number; caseReference: string; coordinatorName: string; supportType: string;
        requestedAmountUsd: number; justification: string; status: string; adminFeedback: string | null;
      }>>(
        '/admin/assistance-requests',
      ),
    enabled: canManageAssistance && !publishingOnly,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['admin-article-categories'],
    queryFn: () => apiRequest<Array<{ id: number; name: string }>>('/admin/article-categories'),
    enabled: canManageNews,
  });
  const { data: articlesData, isLoading: articlesLoading, isError: articlesError } = useQuery({
    queryKey: ['admin-articles'],
    queryFn: () => apiRequest<Array<{
      id: number; title: string; summary: string; body: string; coverImageUrl: string | null;
      status: string; categoryId: number; categoryName: string;
      authorName: string | null; publishedAt: string;
    }>>('/admin/articles'),
    enabled: canManageNews,
  });
  const { data: reportsData, isLoading: reportsLoading, isError: reportsError } = useQuery({
    queryKey: ['admin-field-reports'],
    queryFn: () => apiRequest<Array<{
      id: number; coordinatorName: string | null; visitDate: string; summary: string; peopleReached: number;
      regionName: string; caseReference: string | null; activities: Array<{ activityTitle: string; notes: string | null }>;
    }>>('/admin/field-reports'),
    enabled: canManageOutreach && !publishingOnly,
  });
  const { data: announcementsData, isLoading: announcementsLoading } = useQuery({
    queryKey: ['admin-announcements'],
    queryFn: () => apiRequest<Array<{ id: number; title: string; targetRole: string; publishedAt: string }>>('/admin/announcements'),
    enabled: canManageOutreach,
  });

  const publishArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const response = await apiRequest('/admin/articles', {
        method: 'POST',
        body: JSON.stringify({
          title: articleTitle,
          summary: articleSummary,
          body: articleBody,
          categoryId: Number(articleCategoryId),
          coverImageUrl: articleCoverImageUrl.trim() || undefined,
        }),
      });
      setFeedback(response.message);
      setArticleTitle('');
      setArticleSummary('');
      setArticleBody('');
      setArticleCategoryId('');
      setArticleCoverImageUrl('');
      await qc.invalidateQueries({ queryKey: ['admin-articles'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Article draft could not be saved.');
    }
  };

  const changeArticleStatus = async (id: number, status: string) => {
    const notes = articleNotes[id]?.trim() || '';
    if (['APPROVED', 'PUBLISHED', 'REVISION_REQUESTED', 'REJECTED'].includes(status) && notes.length < 8) {
      setFeedback('Provide at least 8 characters explaining the editorial decision.');
      return;
    }
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/articles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes }),
      });
      setFeedback(response.message);
      setArticleNotes((current) => ({ ...current, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-articles'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Article status could not be updated.');
    }
  };

  const saveArticle = async (id: number) => {
    const edits = articleEdits[id];
    if (!edits) return;
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/articles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: edits.title,
          summary: edits.summary,
          body: edits.body,
          categoryId: Number(edits.categoryId),
          coverImageUrl: edits.coverImageUrl,
        }),
      });
      setFeedback(response.message);
      setArticleEdits((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      await qc.invalidateQueries({ queryKey: ['admin-articles'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Article edits could not be saved.');
    }
  };

  const updateArticleEdit = (
    article: { id: number; title: string; summary: string; body: string; categoryId: number; coverImageUrl: string | null },
    field: 'title' | 'summary' | 'body' | 'categoryId' | 'coverImageUrl',
    value: string,
  ) => {
    setArticleEdits((current) => ({
      ...current,
      [article.id]: {
        title: current[article.id]?.title ?? article.title,
        summary: current[article.id]?.summary ?? article.summary,
        body: current[article.id]?.body ?? article.body,
        categoryId: current[article.id]?.categoryId ?? String(article.categoryId),
        coverImageUrl: current[article.id]?.coverImageUrl ?? article.coverImageUrl ?? '',
        [field]: value,
      },
    }));
  };

  const publishAnnouncement = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    try {
      const response = await apiRequest('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: announcementTitle, body: announcementBody, targetRole: announcementAudience }),
      });
      setFeedback(response.message);
      setAnnouncementTitle('');
      setAnnouncementBody('');
      await qc.invalidateQueries({ queryKey: ['admin-announcements'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'Announcement could not be published.');
    }
  };

  const reviewAssistanceRequest = async (id: number, status: string) => {
    const adminFeedback = assistanceNotes[id]?.trim() || '';
    if (adminFeedback.length < 8) {
      setFeedback('Provide at least 8 characters explaining the assistance decision.');
      return;
    }
    setFeedback(null);
    try {
      const response = await apiRequest(`/admin/assistance-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminFeedback }),
      });
      setFeedback(response.message);
      setAssistanceNotes((current) => ({ ...current, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-assistance'] });
    } catch (actionError) {
      setFeedback(actionError instanceof Error ? actionError.message : 'The assistance decision could not be saved.');
    }
  };

  return (
    <div className="space-y-6">
      {!publishingOnly && <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Operations & programme management</p>
        <h2 className="font-editorial text-2xl font-semibold">Outreach & Public Relations</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Coordinate field outreach, public information, announcements and assistance workflows.</p>
      </header>}
      {feedback && <p role="status" className="text-sm text-[#16865D]">{feedback}</p>}
      {(assistanceError || articlesError || reportsError) && (
        <p role="alert" className="text-sm text-rose-600">One or more Operations records could not be loaded. Refresh and retry.</p>
      )}

      {canManageNews && <section className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-editorial text-xl font-semibold">News Publishing Workflow</h2>
          <p className="mt-1 text-xs text-slate-500">Articles remain unpublished until they are reviewed and explicitly published.</p>
        </div>
        {articlesLoading ? <p className="text-xs text-slate-500">Loading articles…</p> : (articlesData?.data || []).length === 0 ? (
          <p className="text-xs text-slate-500">No article records.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(articlesData?.data || []).map((article) => (
              <div key={article.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{article.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">{article.categoryName} · {article.authorName || 'Author not listed'} · {article.status}</p>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{article.summary}</p>
                  </div>
                </div>
                {['DRAFT', 'REVISION_REQUESTED'].includes(article.status) && (
                  <details className="text-xs">
                    <summary className="cursor-pointer font-semibold">Edit article content</summary>
                    <div className="mt-3 space-y-2">
                      <input value={articleEdits[article.id]?.title ?? article.title}
                        onChange={(event) => updateArticleEdit(article, 'title', event.target.value)}
                        aria-label={`Article title ${article.id}`} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]" />
                      <select value={articleEdits[article.id]?.categoryId ?? String(article.categoryId)}
                        onChange={(event) => updateArticleEdit(article, 'categoryId', event.target.value)}
                        aria-label={`Article category ${article.id}`} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]">
                        {(categoriesData?.data || []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                      <textarea rows={2} value={articleEdits[article.id]?.summary ?? article.summary}
                        onChange={(event) => updateArticleEdit(article, 'summary', event.target.value)}
                        aria-label={`Article summary ${article.id}`} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]" />
                      <textarea rows={5} value={articleEdits[article.id]?.body ?? article.body}
                        onChange={(event) => updateArticleEdit(article, 'body', event.target.value)}
                        aria-label={`Article body ${article.id}`} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]" />
                      <input value={articleEdits[article.id]?.coverImageUrl ?? article.coverImageUrl ?? ''}
                        onChange={(event) => updateArticleEdit(article, 'coverImageUrl', event.target.value)}
                        aria-label={`Article cover image URL ${article.id}`} placeholder="Featured image URL (optional)"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]" />
                      <button type="button" onClick={() => saveArticle(article.id)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Save article edits</button>
                    </div>
                  </details>
                )}
                {['SUBMITTED', 'APPROVED'].includes(article.status) && (
                  <input aria-label={`Editorial decision notes for ${article.title}`} value={articleNotes[article.id] || ''}
                    onChange={(event) => setArticleNotes((current) => ({ ...current, [article.id]: event.target.value }))}
                    placeholder="Editorial notes (required for revision or rejection)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-xs" />
                )}
                <div className="flex flex-wrap gap-2">
                  {article.status === 'DRAFT' && <button type="button" onClick={() => changeArticleStatus(article.id, 'SUBMITTED')} className="text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">Submit for review</button>}
                  {article.status === 'SUBMITTED' && <>
                    <button type="button" disabled={articleNotes[article.id]?.trim().length < 8} onClick={() => changeArticleStatus(article.id, 'APPROVED')} className="text-xs font-semibold text-[#16865D] disabled:opacity-50">Approve</button>
                    <button type="button" disabled={articleNotes[article.id]?.trim().length < 8} onClick={() => changeArticleStatus(article.id, 'REVISION_REQUESTED')} className="text-xs font-semibold text-amber-700 disabled:opacity-50">Request revision</button>
                    <button type="button" disabled={articleNotes[article.id]?.trim().length < 8} onClick={() => changeArticleStatus(article.id, 'REJECTED')} className="text-xs font-semibold text-rose-600 disabled:opacity-50">Reject</button>
                  </>}
                  {article.status === 'APPROVED' && <button type="button" disabled={articleNotes[article.id]?.trim().length < 8} onClick={() => changeArticleStatus(article.id, 'PUBLISHED')} className="text-xs font-semibold text-[#16865D] disabled:opacity-50">Publish</button>}
                  {article.status === 'REVISION_REQUESTED' && <button type="button" onClick={() => changeArticleStatus(article.id, 'DRAFT')} className="text-xs font-semibold text-[#123F69] dark:text-[#00BCEB]">Return to draft</button>}
                  {['PUBLISHED', 'REJECTED'].includes(article.status) && <button type="button" onClick={() => changeArticleStatus(article.id, 'ARCHIVED')} className="text-xs font-semibold text-slate-500">Archive</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>}

      <section className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-editorial text-xl font-semibold">Operational Announcements</h2>
        {canCreateAnnouncements && <form onSubmit={publishAnnouncement} className="space-y-3">
          <input required minLength={5} maxLength={180} value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)}
            placeholder="Announcement title" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
          <textarea required minLength={20} maxLength={4000} rows={3} value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)}
            placeholder="Announcement details" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
          <div className="flex flex-wrap items-center gap-3">
            <select value={announcementAudience} onChange={(event) => setAnnouncementAudience(event.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm">
              <option value="ALL">All active users</option>
              <option value="COMMUNITY_COORDINATOR">Active coordinators</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-xs font-semibold">Publish & notify audience</button>
          </div>
        </form>}
        {canManageOutreach && <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
          <h3 className="text-xs font-semibold">Recent announcements</h3>
          {announcementsLoading ? <p className="mt-2 text-xs text-slate-500">Loading announcements…</p> : (
            <ul className="mt-2 space-y-1 text-xs text-slate-500">
              {(announcementsData?.data || []).slice(0, 5).map((announcement) => (
                <li key={announcement.id}>{announcement.title} · {announcement.targetRole}</li>
              ))}
              {(announcementsData?.data || []).length === 0 && <li>No announcements published.</li>}
            </ul>
          )}
        </div>}
      </section>

      {canManageOutreach && !publishingOnly && <section className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="font-editorial text-xl font-semibold">Field Outreach Reports</h2>
        {reportsLoading ? <p className="text-xs text-slate-500">Loading field reports…</p> : (reportsData?.data || []).length === 0 ? (
          <p className="text-xs text-slate-500">No field reports have been submitted.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {(reportsData?.data || []).map((report) => (
              <li key={report.id} className="py-3 text-xs">
                <p className="font-semibold">{report.regionName} · {report.coordinatorName || 'Coordinator'} · {report.visitDate} · People reached: {report.peopleReached}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{report.summary}</p>
                {report.caseReference && <p className="mt-1 text-slate-500">Related case: {report.caseReference}</p>}
                {report.activities.map((activity, index) => <p key={`${report.id}-${index}`} className="mt-1 text-slate-500">{activity.activityTitle}{activity.notes ? ` — ${activity.notes}` : ''}</p>)}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {canManageAssistance && !publishingOnly && <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-editorial text-xl font-semibold">Pending Coordinator Assistance Requests</h2>
        {assistanceLoading && <p className="text-xs text-slate-500">Loading assistance requests…</p>}
        {(assistData?.data || []).length === 0 ? (
          <p className="text-xs text-[#748196]">No assistance requests submitted.</p>
        ) : (
          <div className="space-y-2">
            {(assistData?.data || []).map((a) => (
              <div key={a.id} className="grid gap-3 py-3 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="font-mono-tabular font-semibold">{a.caseReference}</span> · {a.supportType} (${Number(a.requestedAmountUsd).toLocaleString()}) · {a.status}
                  {a.justification && <p className="mt-1 text-slate-500">{a.justification}</p>}
                  {a.adminFeedback && <p className="mt-1 text-slate-500">Previous feedback: {a.adminFeedback}</p>}
                </div>
                <input aria-label={`Decision feedback for request ${a.id}`} value={assistanceNotes[a.id] || ''}
                  onChange={(event) => setAssistanceNotes((current) => ({ ...current, [a.id]: event.target.value }))}
                  placeholder="Document the decision or additional information required"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324]" />
                {['SUBMITTED', 'UNDER_REVIEW'].includes(a.status) && <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => reviewAssistanceRequest(a.id, 'UNDER_REVIEW')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold">Begin review</button>
                  <button type="button" onClick={() => reviewAssistanceRequest(a.id, 'APPROVED')} className="px-3 py-1 rounded bg-[#16865D] text-white font-semibold">Approve</button>
                  <button type="button" onClick={() => reviewAssistanceRequest(a.id, 'REJECTED')} className="px-3 py-1 rounded border border-rose-300 text-rose-600 font-semibold">Reject</button>
                </div>}
              </div>
            ))}
          </div>
        )}
      </div>}

      {canManageNews && <form onSubmit={publishArticle} className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h3 className="font-editorial text-lg font-semibold">Create News Draft</h3>
        <input required minLength={5} maxLength={200} value={articleTitle} onChange={(e) => setArticleTitle(e.target.value)} placeholder="Article headline" className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <select required value={articleCategoryId} onChange={(e) => setArticleCategoryId(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm">
          <option value="">Select a news category</option>
          {(categoriesData?.data || []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
        <input required minLength={15} maxLength={2000} value={articleSummary} onChange={(e) => setArticleSummary(e.target.value)} placeholder="Brief summary" className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <textarea required minLength={40} maxLength={20000} rows={5} value={articleBody} onChange={(e) => setArticleBody(e.target.value)} placeholder="Full article copy" className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <input type="url" maxLength={500} value={articleCoverImageUrl} onChange={(e) => setArticleCoverImageUrl(e.target.value)} placeholder="Featured image URL (optional)" className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
        <button type="submit" disabled={!articleCategoryId} className="px-5 py-2 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-xs font-semibold disabled:opacity-50">
          Save Draft
        </button>
      </form>}
    </div>
  );
}
