import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, ReceiptText, Upload } from 'lucide-react';
import { apiRequest } from '../../../services/api';
import {
  openExternalContributionReceipt,
  type ExternalContributionReceipt,
} from '../../../app/utils/externalContributionReceipt';

interface CampaignOption {
  id: number;
  title: string;
  currency: string;
}

interface ContributionRow {
  id: number;
  donationReference: string;
  campaignTitle: string | null;
  amount: number | string;
  currency: string;
  donorName: string;
  isAnonymous: boolean;
  bankName: string;
  bankReference: string;
  transferDate: string;
  status: string;
  verificationNotes: string | null;
  receiptNumber: string | null;
  evidenceMediaId: number;
}

const fieldClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white';

export function CoordinatorExternalContributionsPanel() {
  const queryClient = useQueryClient();
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [evidenceMediaId, setEvidenceMediaId] = useState<number | null>(null);
  const [evidenceName, setEvidenceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const campaignsQuery = useQuery({
    queryKey: ['active-contribution-campaigns'],
    queryFn: () => apiRequest<CampaignOption[]>('/campaigns?status=ACTIVE'),
  });
  const contributionsQuery = useQuery({
    queryKey: ['coordinator-external-contributions'],
    queryFn: () => apiRequest<ContributionRow[]>('/coordinator/external-contributions'),
  });

  const uploadEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setError('Upload a JPG, PNG, WebP or PDF file up to 5 MB.');
      event.target.value = '';
      return;
    }
    const body = new FormData();
    body.append('file', file);
    body.append('scope', 'PRIVATE_CASE_EVIDENCE');
    setBusy(true);
    try {
      const result = await apiRequest<{ id: number; safeFilename: string }>('/media/upload', {
        method: 'POST',
        body,
      });
      setEvidenceMediaId(result.data.id);
      setEvidenceName(file.name);
      setMessage('Bank-issued evidence uploaded to the private document vault.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Evidence upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitContribution = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!evidenceMediaId) {
      setError('Upload bank-issued confirmation before submitting.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest('/coordinator/external-contributions', {
        method: 'POST',
        body: JSON.stringify({
          donorName,
          donorEmail,
          campaignId: campaignId || null,
          amount: Number(amount),
          currency,
          isAnonymous,
          bankName,
          bankReference,
          transferDate,
          notes,
          evidenceMediaId,
        }),
      });
      setMessage(result.message);
      setDonorName('');
      setDonorEmail('');
      setCampaignId('');
      setAmount('');
      setCurrency('USD');
      setIsAnonymous(false);
      setBankName('');
      setBankReference('');
      setTransferDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setEvidenceMediaId(null);
      setEvidenceName('');
      await queryClient.invalidateQueries({ queryKey: ['coordinator-external-contributions'] });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Contribution could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  const viewEvidence = async (mediaId: number) => {
    const popup = window.open('', '_blank');
    if (!popup) {
      setError('Please allow pop-ups to view private evidence.');
      return;
    }
    try {
      const result = await apiRequest<{ signedUrl: string }>(`/media/private/${mediaId}/signed-url`);
      popup.location.href = new URL(result.data.signedUrl, window.location.origin).toString();
    } catch (viewError) {
      popup.close();
      setError(viewError instanceof Error ? viewError.message : 'Unable to open private evidence.');
    }
  };

  const viewReceipt = (id: number) => openExternalContributionReceipt(async () => {
    const result = await apiRequest<ExternalContributionReceipt>(`/coordinator/external-contributions/${id}/receipt`);
    return result.data;
  }).catch((receiptError) => setError(
    receiptError instanceof Error ? receiptError.message : 'Receipt is unavailable.',
  ));

  const records = contributionsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">Offline contribution control</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">External contributions</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
          Record a contribution only after the funds have arrived through the organisation&apos;s bank.
          Attach bank-issued evidence. An administrator who did not submit the record must verify it
          before it enters the confirmed donation ledger or an acknowledgement receipt is issued.
        </p>
      </header>
      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}

      <section className="hb-panel p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Submit received contribution</h2>
        <p className="mt-1 text-xs text-slate-500">Online card and payment processing are not provided.</p>
        <form onSubmit={submitContribution} className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Contributor name *</label>
            <input required maxLength={120} value={donorName} onChange={(event) => setDonorName(event.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Contributor email *</label>
            <input required type="email" maxLength={255} value={donorEmail} onChange={(event) => setDonorEmail(event.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Campaign (optional)</label>
            <select value={campaignId} onChange={(event) => setCampaignId(event.target.value)} className={fieldClass}>
              <option value="">General fund</option>
              {(campaignsQuery.data?.data || []).map((campaign) => (
                <option key={campaign.id} value={campaign.id}>{campaign.title}</option>
              ))}
            </select>
            {campaignsQuery.isError && <p role="alert" className="mt-1 text-[11px] text-rose-700">Active campaigns could not be loaded.</p>}
          </div>
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold">Amount received *</label>
              <input required type="number" min="0.01" max="1000000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold">Currency *</label>
              <input required maxLength={3} minLength={3} value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} className={fieldClass} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} />
            Keep the contributor anonymous in public reporting
          </label>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Bank name *</label>
            <input required maxLength={120} value={bankName} onChange={(event) => setBankName(event.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Bank transaction reference *</label>
            <input required minLength={4} maxLength={120} value={bankReference} onChange={(event) => setBankReference(event.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Transfer date *</label>
            <input required type="date" max={new Date().toISOString().slice(0, 10)} value={transferDate} onChange={(event) => setTransferDate(event.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold">Submission notes *</label>
            <textarea required minLength={8} maxLength={1500} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} className={fieldClass} />
          </div>
          <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 p-4 dark:border-slate-700">
            <label className="flex cursor-pointer items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Upload className="h-5 w-5" /></span>
              <span><span className="block text-xs font-bold">Bank-issued transfer confirmation *</span><span className="mt-1 block text-[11px] text-slate-500">JPG, PNG, WebP or PDF · maximum 5 MB</span></span>
              <input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,application/pdf,image/jpeg,image/png,image/webp" onChange={uploadEvidence} />
            </label>
            {evidenceMediaId && <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" />{evidenceName} uploaded securely</p>}
          </div>
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="max-w-xl text-[11px] leading-5 text-slate-500">Do not upload card details, passwords, PINs or complete account numbers.</p>
            <button type="submit" disabled={busy || !evidenceMediaId} className="rounded-xl bg-slate-950 px-5 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-cyan-400 dark:text-slate-950">
              {busy ? 'Submitting…' : 'Submit for independent review'}
            </button>
          </div>
        </form>
      </section>

      <section className="hb-panel overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">My submitted contributions</h2>
          <p className="mt-1 text-xs text-slate-500">A contribution is not confirmed until the independent review is complete.</p>
        </div>
        {contributionsQuery.isPending ? <p role="status" className="p-5 text-xs text-slate-500">Loading contributions…</p> :
          contributionsQuery.isError ? <p role="alert" className="p-5 text-xs text-rose-700">Contribution records could not be loaded.</p> :
            records.length === 0 ? <p className="p-5 text-xs text-slate-500">No external contributions have been submitted.</p> :
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((record) => (
                  <article key={record.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold text-cyan-800 dark:text-cyan-300">{record.donationReference} · {record.bankReference}</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{record.donorName}{record.isAnonymous ? ' · Publicly anonymous' : ''}</p>
                      <p className="mt-1 text-xs text-slate-500">{record.campaignTitle || 'General fund'} · {record.amount} {record.currency} · {record.transferDate}</p>
                      {record.verificationNotes && <p className="mt-2 max-w-2xl text-xs text-rose-700 dark:text-rose-300">Review feedback: {record.verificationNotes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${record.status === 'VERIFIED' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : record.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>{record.status.replace('_', ' ')}</span>
                      <button type="button" onClick={() => void viewEvidence(record.evidenceMediaId)} aria-label="View private bank evidence" className="rounded-lg border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300"><ExternalLink className="h-4 w-4" /></button>
                      {record.status === 'VERIFIED' && <button type="button" onClick={() => void viewReceipt(record.id)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white"><ReceiptText className="h-3.5 w-3.5" />Receipt</button>}
                    </div>
                  </article>
                ))}
              </div>}
      </section>
    </div>
  );
}
