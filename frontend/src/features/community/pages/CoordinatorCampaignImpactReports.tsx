import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../services/api';

interface AssignedCampaign {
  id: number;
  title: string;
  currency: string;
  status: string;
}

interface CampaignImpactReport {
  id: number;
  actualBeneficiariesReached: number;
  fundsUtilized: number | string;
  currency: string;
  activitiesCompleted: string;
  outcomesAchieved: string;
  status: string;
  verificationNotes: string | null;
  submittedAt: string;
}

export function CoordinatorCampaignImpactReports() {
  const queryClient = useQueryClient();
  const [campaignId, setCampaignId] = useState('');
  const [beneficiaries, setBeneficiaries] = useState('');
  const [fundsUtilized, setFundsUtilized] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [activities, setActivities] = useState('');
  const [outcomes, setOutcomes] = useState('');
  const [evidenceMediaId, setEvidenceMediaId] = useState<number | null>(null);
  const [evidenceName, setEvidenceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const campaignsQuery = useQuery({
    queryKey: ['coordinator-campaigns'],
    queryFn: () => apiRequest<AssignedCampaign[]>('/coordinator/campaigns'),
  });
  const reportsQuery = useQuery({
    queryKey: ['coordinator-campaign-impact', campaignId],
    queryFn: () => apiRequest<CampaignImpactReport[]>(`/coordinator/campaigns/${campaignId}/impact-reports`),
    enabled: Boolean(campaignId),
  });
  const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#071324]';

  const uploadEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !campaignId) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'PRIVATE_CAMPAIGN_EVIDENCE');
    formData.append('campaignId', campaignId);
    setError(null);
    try {
      const response = await apiRequest<{ id: number; safeFilename: string }>('/media/upload', {
        method: 'POST',
        body: formData,
      });
      setEvidenceMediaId(response.data.id);
      setEvidenceName(response.data.safeFilename);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Private report evidence could not be uploaded.');
    }
  };

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!campaignId) {
      setError('Select an assigned campaign before submitting a report.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await apiRequest(`/coordinator/campaigns/${campaignId}/impact-reports`, {
        method: 'POST',
        body: JSON.stringify({
          actualBeneficiariesReached: Number(beneficiaries),
          fundsUtilized: Number(fundsUtilized),
          currency,
          activitiesCompleted: activities,
          outcomesAchieved: outcomes,
          ...(evidenceMediaId ? { evidenceMediaId } : {}),
        }),
      });
      setMessage(response.message);
      setBeneficiaries('');
      setFundsUtilized('');
      setActivities('');
      setOutcomes('');
      setEvidenceMediaId(null);
      setEvidenceName('');
      await queryClient.invalidateQueries({ queryKey: ['coordinator-campaign-impact', campaignId] });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Impact report could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-5">
      <header>
        <h2 className="font-editorial text-2xl font-semibold">Campaign impact reporting</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Report aggregate reach and programme outcomes for campaigns assigned to you. Do not include beneficiary names or private identifying details.
        </p>
      </header>
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{message}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">{error}</p>}
      {campaignsQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading assigned campaigns…</p>}
      {campaignsQuery.isError && <p role="alert" className="text-sm text-rose-600">Assigned campaigns could not be loaded.</p>}
      {!campaignsQuery.isLoading && !campaignsQuery.isError && !campaignsQuery.data?.data.length && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
          No campaigns are currently assigned to your account.
        </p>
      )}
      {campaignsQuery.data?.data.length ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <form onSubmit={submitReport} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D223D]">
            <label className="block text-sm font-medium">Assigned campaign <span className="text-rose-600">Required</span>
              <select required value={campaignId} onChange={(event) => {
                setCampaignId(event.target.value);
                const nextCampaign = campaignsQuery.data?.data.find((item) => String(item.id) === event.target.value);
                if (nextCampaign) setCurrency(nextCampaign.currency);
                setEvidenceMediaId(null);
                setEvidenceName('');
              }} className={fieldClass}>
                <option value="">Select a campaign</option>
                {campaignsQuery.data.data.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.status}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">Actual beneficiaries reached
                <input required type="number" min="0" max="10000000" step="1" value={beneficiaries}
                  onChange={(event) => setBeneficiaries(event.target.value)} className={fieldClass} />
              </label>
              <label className="block text-sm font-medium">Funds utilized
                <input required type="number" min="0" max="999999999999.99" step="0.01" value={fundsUtilized}
                  onChange={(event) => setFundsUtilized(event.target.value)} className={fieldClass} />
              </label>
            </div>
            <label className="block text-sm font-medium">Report currency
              <input value={currency} readOnly aria-readonly="true" className={`${fieldClass} bg-slate-50 dark:bg-slate-900`} />
            </label>
            <label className="block text-sm font-medium">Project activities completed
              <textarea required minLength={20} maxLength={5000} rows={3} value={activities}
                onChange={(event) => setActivities(event.target.value)} className={fieldClass} />
            </label>
            <label className="block text-sm font-medium">Outcomes achieved
              <textarea required minLength={20} maxLength={5000} rows={3} value={outcomes}
                onChange={(event) => setOutcomes(event.target.value)} className={fieldClass} />
            </label>
            <label className="block text-sm font-medium">Supporting evidence <span className="text-slate-500">Optional · private</span>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/avif"
                onChange={(event) => void uploadEvidence(event)} className="mt-2 block w-full text-sm" disabled={!campaignId || busy} />
              {evidenceName && <span className="mt-1 block text-xs text-slate-500">{evidenceName} securely attached</span>}
            </label>
            <button type="submit" disabled={!campaignId || busy}
              className="rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 dark:bg-[#00BCEB] dark:text-[#071324]">
              {busy ? 'Submitting…' : 'Submit for administrative verification'}
            </button>
          </form>

          <div className="space-y-3">
            <h3 className="font-semibold">Your submitted reports</h3>
            {reportsQuery.isLoading && <p role="status" className="text-sm text-slate-500">Loading reports…</p>}
            {reportsQuery.isError && <p role="alert" className="text-sm text-rose-600">Reports could not be loaded.</p>}
            {!reportsQuery.isLoading && !reportsQuery.isError && !reportsQuery.data?.data.length && (
              <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500 dark:border-slate-700">No impact reports submitted for this campaign yet.</p>
            )}
            {reportsQuery.data?.data.map((report) => (
              <article key={report.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D223D]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">Report · {new Date(report.submittedAt).toLocaleDateString()}</p>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold dark:bg-slate-800">{report.status.replaceAll('_', ' ')}</span>
                </div>
                <p className="mt-2 text-sm">Beneficiaries reached: {report.actualBeneficiariesReached.toLocaleString()}</p>
                <p className="text-sm">Funds utilized: {report.currency} {Number(report.fundsUtilized).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{report.activitiesCompleted}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{report.outcomesAchieved}</p>
                {report.verificationNotes && <p className="mt-3 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">Reviewer feedback: {report.verificationNotes}</p>}
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
