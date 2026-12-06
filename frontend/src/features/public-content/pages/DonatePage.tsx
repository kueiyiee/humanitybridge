import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Landmark, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../../services/api';

type ContributionType = 'MONETARY' | 'IN_KIND';
type SupportTargetType = 'GENERAL' | 'STORY' | 'CASE' | 'CAMPAIGN';

interface SubmissionReceipt {
  reference: string;
  status: string;
}

interface ContributionStatus {
  referenceCode: string;
  status: string;
  contributionType: string;
  updatedAt: string;
}

function createSubmissionKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const fieldClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300';

export function DonatePage() {
  const [searchParams] = useSearchParams();
  const initialTargetType: SupportTargetType = searchParams.has('case')
    ? 'CASE'
    : searchParams.has('campaign')
      ? 'CAMPAIGN'
      : 'GENERAL';
  const initialTargetIdentifier = searchParams.get('case') || searchParams.get('campaign') || '';
  const [targetType, setTargetType] = useState<SupportTargetType>(initialTargetType);
  const [targetIdentifier, setTargetIdentifier] = useState(initialTargetIdentifier);
  const [contributionType, setContributionType] = useState<ContributionType>('MONETARY');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [submissionKey] = useState(createSubmissionKey);
  const [statusReference, setStatusReference] = useState('');
  const [contributionStatus, setContributionStatus] = useState<ContributionStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    formData.set('targetType', targetType);
    if (targetType !== 'GENERAL') formData.set('targetIdentifier', targetIdentifier);
    formData.set('contributionType', contributionType);
    formData.set('isAnonymous', String(formData.has('isAnonymous')));
    try {
      const response = await apiRequest<SubmissionReceipt>('/public/support-contributions', {
        method: 'POST',
        headers: { 'Idempotency-Key': submissionKey },
        body: formData,
      });
      setReceipt(response.data);
      setStatusReference(response.data.reference);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Your support offer could not be submitted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const checkStatus = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusError(null);
    setContributionStatus(null);
    setIsCheckingStatus(true);
    try {
      const response = await apiRequest<ContributionStatus>(
        `/public/support-contributions/${encodeURIComponent(statusReference.trim())}/status`,
      );
      setContributionStatus(response.data);
    } catch (statusCheckError) {
      setStatusError(statusCheckError instanceof Error ? statusCheckError.message : 'The submission status could not be checked.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 dark:bg-slate-950 sm:py-16">
      <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8 lg:p-10">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300">
          <Landmark className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Financial transparency</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Support a community</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
          HumanityBridge SS does not accept online payments or collect card details through this website. Use this form to record an external transfer already made through independently confirmed organisational instructions, or to offer in-kind support.
        </p>
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <strong>Protect yourself from fraud.</strong> Do not transfer funds to a personal account or rely on bank details sent through an unverified message. Contact the organisation through its officially published channels to confirm current bank instructions. Submitting this form is not a payment, verification, receipt, or confirmation that an in-kind item has been received.
        </div>

        {receipt ? (
          <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Submission received for review</h2>
                <p className="mt-1 text-sm leading-6 text-emerald-900 dark:text-emerald-100">
                  Keep this reference for status enquiries: <strong className="font-mono">{receipt.reference}</strong>. The submission is not yet verified or marked as received.
                </p>
                <Link to="/" className="mt-4 inline-flex min-h-11 items-center font-semibold text-emerald-900 underline underline-offset-4 dark:text-emerald-200">
                  Return to HumanityBridge SS
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="mt-8 space-y-6">
            {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error}</p>}

            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-bold text-slate-900 dark:text-white">What would you like to offer?</legend>
              {([
                ['MONETARY', 'External transfer already made'],
                ['IN_KIND', 'Goods or professional services'],
              ] as const).map(([value, label]) => (
                <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${contributionType === value ? 'border-cyan-600 bg-cyan-50 dark:border-cyan-500 dark:bg-cyan-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                  <input type="radio" name="contributionTypeChoice" value={value} checked={contributionType === value} onChange={() => setContributionType(value)} className="h-4 w-4 accent-cyan-600" />
                  {label}
                </label>
              ))}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="support-target-type" className={labelClass}>Where should it be directed?</label>
                <select id="support-target-type" value={targetType} onChange={(event) => {
                  const value = event.target.value;
                  if (['GENERAL', 'STORY', 'CASE', 'CAMPAIGN'].includes(value)) {
                    setTargetType(value as SupportTargetType);
                    setTargetIdentifier(value === initialTargetType ? initialTargetIdentifier : '');
                  }
                }} className={fieldClass}>
                  <option value="GENERAL">General support</option>
                  <option value="STORY">Published story</option>
                  <option value="CASE">Verified case</option>
                  <option value="CAMPAIGN">Active campaign</option>
                </select>
              </div>
              {targetType !== 'GENERAL' && (
                <div>
                  <label htmlFor="support-target-identifier" className={labelClass}>Public reference or URL slug</label>
                  <input id="support-target-identifier" name="targetIdentifier" value={targetIdentifier} onChange={(event) => setTargetIdentifier(event.target.value)} required maxLength={180} className={fieldClass} />
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">The selected public item will be checked before the submission is accepted.</p>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="support-name" className={labelClass}>Your name or organisation</label>
                <input id="support-name" name="donorName" autoComplete="name" required minLength={2} maxLength={120} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="support-email" className={labelClass}>Email address</label>
                <input id="support-email" name="donorEmail" type="email" autoComplete="email" required maxLength={255} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="support-phone" className={labelClass}>Phone (optional)</label>
                <input id="support-phone" name="donorPhone" type="tel" autoComplete="tel" maxLength={48} className={fieldClass} />
              </div>
              <label className="inline-flex min-h-11 items-center gap-3 text-sm text-slate-700 dark:text-slate-300 sm:pt-5">
                <input type="checkbox" name="isAnonymous" className="h-4 w-4 accent-cyan-600" />
                Keep my name private in public reports
              </label>
            </div>

            {contributionType === 'MONETARY' ? (
              <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2 sm:p-5">
                <legend className="px-1 text-sm font-bold text-slate-900 dark:text-white">External transfer details</legend>
                <div>
                  <label htmlFor="support-amount" className={labelClass}>Amount transferred</label>
                  <input id="support-amount" name="amount" type="number" step="0.01" min="0.01" max="999999999999.99" required className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-currency" className={labelClass}>Currency (ISO code)</label>
                  <input id="support-currency" name="currency" defaultValue="USD" required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-method" className={labelClass}>Transfer method</label>
                  <select id="support-method" name="paymentMethod" required className={fieldClass}>
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="MOBILE_MONEY">Mobile money transfer</option>
                    <option value="OTHER_EXTERNAL">Other external method</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="support-provider" className={labelClass}>Bank or service name</label>
                  <input id="support-provider" name="paymentProvider" required minLength={2} maxLength={120} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-reference" className={labelClass}>External transaction reference</label>
                  <input id="support-reference" name="paymentReference" required minLength={4} maxLength={120} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-date" className={labelClass}>Transfer date</label>
                  <input id="support-date" name="paymentDate" type="date" required className={fieldClass} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="support-evidence" className={labelClass}>Payment evidence (optional)</label>
                  <input id="support-evidence" name="paymentEvidence" type="file" accept=".jpg,.jpeg,.png,.webp,.avif,.pdf,image/jpeg,image/png,image/webp,image/avif,application/pdf" className={`${fieldClass} py-2`} />
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">JPG, PNG, WebP, AVIF or PDF, up to 5 MB. Evidence is stored privately for authorised review.</p>
                </div>
              </fieldset>
            ) : (
              <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2 sm:p-5">
                <legend className="px-1 text-sm font-bold text-slate-900 dark:text-white">In-kind offer details</legend>
                <div>
                  <label htmlFor="support-item-type" className={labelClass}>Type of offer</label>
                  <select id="support-item-type" name="itemType" required className={fieldClass}>
                    <option value="FOOD">Food</option>
                    <option value="CLOTHING">Clothing</option>
                    <option value="MEDICAL_SUPPLIES">Medical supplies</option>
                    <option value="EDUCATIONAL_MATERIALS">Educational materials</option>
                    <option value="EQUIPMENT">Equipment</option>
                    <option value="PROFESSIONAL_SERVICES">Professional services</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="support-quantity" className={labelClass}>Quantity</label>
                  <input id="support-quantity" name="quantity" required maxLength={80} className={fieldClass} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="support-description" className={labelClass}>Describe the offer</label>
                  <textarea id="support-description" name="itemDescription" required minLength={5} maxLength={2000} rows={3} className={`${fieldClass} py-2.5`} />
                </div>
                <div>
                  <label htmlFor="support-estimated-value" className={labelClass}>Estimated value (optional)</label>
                  <input id="support-estimated-value" name="estimatedValue" type="number" step="0.01" min="0.01" max="999999999999.99" className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-estimated-currency" className={labelClass}>Value currency (optional)</label>
                  <input id="support-estimated-currency" name="estimatedValueCurrency" maxLength={3} pattern="[A-Za-z]{3}" className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-delivery" className={labelClass}>Proposed delivery method (optional)</label>
                  <input id="support-delivery" name="deliveryMethod" maxLength={160} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="support-delivery-date" className={labelClass}>Expected delivery date (optional)</label>
                  <input id="support-delivery-date" name="expectedDeliveryDate" type="date" className={fieldClass} />
                </div>
              </fieldset>
            )}

            <div>
              <label htmlFor="support-message" className={labelClass}>Additional message (optional)</label>
              <textarea id="support-message" name="message" rows={3} maxLength={1000} className={`${fieldClass} py-2.5`} />
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                External transfers and in-kind offers are reviewed separately by authorised staff. Amounts are not counted in public impact totals until verified, and goods or services are only recorded as received after confirmation.
              </p>
            </div>
            <button type="submit" disabled={isSubmitting} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-slate-950 px-5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 sm:w-auto">
              {isSubmitting ? 'Submitting for review…' : 'Submit support offer'}
            </button>
          </form>
        )}
        <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Check an existing support submission</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">Enter the reference provided after submission. This lookup does not display personal or payment details.</p>
          <form onSubmit={(event) => void checkStatus(event)} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="support-status-reference" className="sr-only">Support submission reference</label>
            <input id="support-status-reference" value={statusReference} onChange={(event) => setStatusReference(event.target.value)} required maxLength={40} className={fieldClass} placeholder="e.g. SUP-…" />
            <button type="submit" disabled={isCheckingStatus} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 px-4 text-xs font-bold disabled:opacity-50 dark:border-slate-700">
              {isCheckingStatus ? 'Checking…' : 'Check status'}
            </button>
          </form>
          {statusError && <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-300">{statusError}</p>}
          {contributionStatus && <div role="status" className="mt-3 rounded-lg bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-700 dark:bg-slate-950/50 dark:text-slate-300">
            <p><strong>{contributionStatus.referenceCode}</strong> · {contributionStatus.contributionType.replaceAll('_', ' ')} · <strong>{contributionStatus.status.replaceAll('_', ' ')}</strong>. Status last updated {new Date(contributionStatus.updatedAt).toLocaleString()}.</p>
            {contributionStatus.status === 'ADDITIONAL_INFO_REQUIRED' && <p className="mt-2">Please contact the organisation through its <Link to="/contact" className="font-semibold underline underline-offset-2">official contact page</Link> and include this reference.</p>}
          </div>}
        </div>
      </section>
    </main>
  );
}
