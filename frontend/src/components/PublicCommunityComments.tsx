import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Send } from 'lucide-react';
import { apiRequest } from '../services/api';

type CommunityResourceType = 'STORY' | 'CASE' | 'CAMPAIGN';

interface PublicComment {
  id: number;
  authorName: string;
  isAnonymous: boolean;
  commentBody: string;
  createdAt: string;
}

function createSubmissionKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function PublicCommunityComments({
  resourceType,
  resourceIdentifier,
}: {
  resourceType: CommunityResourceType;
  resourceIdentifier: string;
}) {
  const submissionKey = useRef(createSubmissionKey());
  const [authorName, setAuthorName] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { data, isPending, isError, error: loadError, refetch } = useQuery({
    queryKey: ['public-comments', resourceType, resourceIdentifier],
    queryFn: () => apiRequest<PublicComment[]>(
      `/public/comments/${resourceType}/${encodeURIComponent(resourceIdentifier)}`,
    ),
  });

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsSubmitting(true);
    try {
      const response = await apiRequest('/public/comments', {
        method: 'POST',
        headers: { 'Idempotency-Key': submissionKey.current },
        body: JSON.stringify({
          resourceType,
          resourceIdentifier,
          authorName,
          authorEmail,
          commentBody,
          isAnonymous,
        }),
      });
      setMessage(response.message);
      setAuthorName('');
      setAuthorEmail('');
      setCommentBody('');
      setIsAnonymous(false);
      submissionKey.current = createSubmissionKey();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Your comment could not be submitted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mt-12 border-t border-slate-200 pt-8 dark:border-slate-800" aria-labelledby="community-comments-heading">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
        <h2 id="community-comments-heading" className="font-editorial text-xl font-semibold text-slate-950 dark:text-white">
          Community reflections
        </h2>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
        Share a respectful message. Comments are reviewed for safeguarding before they appear publicly; your email will not be published.
      </p>

      <div className="mt-6 space-y-4">
        {isPending ? <p role="status" className="text-sm text-slate-500">Loading approved reflections…</p> :
          isError ? (
            <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {loadError instanceof Error ? loadError.message : 'Approved reflections could not be loaded.'}{' '}
              <button type="button" onClick={() => void refetch()} className="min-h-11 underline underline-offset-2">Try again</button>
            </div>
          ) : data?.data?.length ? (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.data.map((comment) => (
                <li key={comment.id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{comment.authorName}</p>
                    <time className="text-xs text-slate-500" dateTime={comment.createdAt}>
                      {new Date(comment.createdAt).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">{comment.commentBody}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">No approved reflections yet.</p>}
      </div>

      <form onSubmit={(event) => void submit(event)} className="mt-6 grid gap-4 sm:grid-cols-2">
        {message && <p role="status" className="sm:col-span-2 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
        {error && <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        <div>
          <label htmlFor="community-comment-name" className="mb-1.5 block text-xs font-semibold">Your name</label>
          <input
            id="community-comment-name"
            autoComplete="name"
            required
            maxLength={120}
            value={authorName}
            onChange={(event) => setAuthorName(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div>
          <label htmlFor="community-comment-email" className="mb-1.5 block text-xs font-semibold">Email (private)</label>
          <input
            id="community-comment-email"
            type="email"
            autoComplete="email"
            required
            maxLength={255}
            value={authorEmail}
            onChange={(event) => setAuthorEmail(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="community-comment-body" className="mb-1.5 block text-xs font-semibold">Your message</label>
          <textarea
            id="community-comment-body"
            required
            minLength={3}
            maxLength={1200}
            rows={4}
            value={commentBody}
            onChange={(event) => setCommentBody(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <label className="sm:col-span-2 inline-flex min-h-11 items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={isAnonymous}
            onChange={(event) => setIsAnonymous(event.target.checked)}
            className="h-4 w-4 accent-cyan-600"
          />
          Display my name as an anonymous supporter
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#123F69] disabled:cursor-wait disabled:opacity-60 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {isSubmitting ? 'Submitting for review…' : 'Submit for review'}
          </button>
        </div>
      </form>
    </section>
  );
}
