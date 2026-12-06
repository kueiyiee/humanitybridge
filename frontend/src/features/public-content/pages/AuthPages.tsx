import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import type { z } from 'zod';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from '../../../../../packages/shared/validation/index';
import { ApiClientError, apiRequest } from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { DASHBOARD_ROLES } from '../../../../../packages/shared/types/index';
import { BrandLogo } from '../../../components/BrandLogo';

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { refreshSession } = useAuth();

  const loginForm = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onLogin = async (values: LoginValues) => {
    if (mfaRequired && !/^\d{6}$/.test(values.mfaCode || '')) {
      loginForm.setError('mfaCode', {
        type: 'validate',
        message: 'Enter the 6-digit authenticator code',
      });
      return;
    }

    loginForm.clearErrors('mfaCode');
    setError(null);
    try {
      const res = await apiRequest<{
        mfaRequired: boolean;
        user?: { role: string };
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      if (res.data.mfaRequired) {
        setMfaRequired(true);
        return;
      }

      await refreshSession();
      const target = res.data.user?.role === DASHBOARD_ROLES.COMMUNITY_COORDINATOR ? '/coordinator' : '/admin';
      navigate(target, { replace: true });
    } catch (e) {
      if (e instanceof ApiClientError) {
        setError(
          e.status >= 500
            ? 'The authentication service is temporarily unavailable. Please try again shortly.'
            : e.message,
        );
        return;
      }
      setError('We could not complete authentication. Check your connection and try again.');
    }
  };

  return (
    <div className="hb-login relative isolate overflow-hidden bg-[#061426] text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#00BCEB]/10 blur-3xl" />
        <div className="absolute -bottom-48 right-[-8rem] h-[30rem] w-[30rem] rounded-full bg-[#164c75]/20 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(120deg,transparent_35%,rgba(255,255,255,0.025)_100%)]" />
      </div>

      <div className="relative mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16 lg:px-8 lg:py-20">
        <section className="mx-auto w-full max-w-xl lg:mx-0">
          <BrandLogo className="mb-9 h-11 w-[132px] sm:mb-12" />
          <h1 className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-300 sm:text-sm">
            SECURE IDENTITY ACCESS
          </h1>
          <h2 className="mt-4 max-w-lg font-editorial text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
            Welcome to HumanityBridge SS
          </h2>
          <p className="mt-5 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
            Authenticate your identity to access your authorised workspace.
          </p>

          <p
            className="mt-8 text-xs font-semibold tracking-[0.12em] text-slate-400 sm:text-sm"
            style={{ fontFamily: '"Plus Jakarta Sans", "Noto Sans", "Segoe UI", "Arial Unicode MS", sans-serif' }}
          >
            ƐGUATH LÄÄTNI TIN CAKÄM LUÄŊ KÄRƆ
          </p>
        </section>

        <section className="mx-auto w-full max-w-xl lg:mx-0 lg:justify-self-end" aria-labelledby="login-form-title">
          <div className="rounded-2xl border border-white/10 bg-[#0b1c31]/90 p-5 shadow-[0_24px_70px_-38px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-8">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#00BCEB]/25 bg-[#00BCEB]/10 text-cyan-300">
                <LockKeyhole className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-slate-400">
                  AUTHORISED PERSONNEL
                </p>
                <h2 id="login-form-title" className="mt-1 font-editorial text-2xl font-semibold text-white sm:text-[1.7rem]">
                  Authentication
                </h2>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-slate-400">
              Enter your registered credentials to continue.
            </p>

            {error && (
              <div role="alert" aria-live="assertive" className="mt-5 flex gap-3 rounded-xl border border-rose-300/20 bg-rose-950/35 p-3.5 text-sm leading-5 text-rose-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={loginForm.handleSubmit(onLogin)}
              className="mt-6 space-y-5"
              aria-busy={loginForm.formState.isSubmitting}
              noValidate
            >
              <div>
                <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-200">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    aria-invalid={Boolean(loginForm.formState.errors.email)}
                    aria-describedby={loginForm.formState.errors.email ? 'login-email-error' : undefined}
                    {...loginForm.register('email')}
                    className="w-full rounded-xl border border-white/10 bg-[#061426]/70 py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-[#00BCEB]/70 focus:ring-4 focus:ring-[#00BCEB]/10 aria-[invalid=true]:border-rose-400/70"
                  />
                </div>
                {loginForm.formState.errors.email && (
                  <p id="login-email-error" className="mt-2 text-xs text-rose-300" role="alert">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-200">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    aria-invalid={Boolean(loginForm.formState.errors.password)}
                    aria-describedby={loginForm.formState.errors.password ? 'login-password-error' : undefined}
                    {...loginForm.register('password')}
                    className="w-full rounded-xl border border-white/10 bg-[#061426]/70 py-3 pl-11 pr-12 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-[#00BCEB]/70 focus:ring-4 focus:ring-[#00BCEB]/10 aria-[invalid=true]:border-rose-400/70"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#00BCEB]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                {loginForm.formState.errors.password && (
                  <p id="login-password-error" className="mt-2 text-xs text-rose-300" role="alert">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              {mfaRequired && (
                <div>
                  <label htmlFor="login-mfa" className="mb-2 block text-sm font-medium text-slate-200">
                    Authenticator code
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                    <input
                      id="login-mfa"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      aria-label="6-digit authenticator code"
                      aria-invalid={Boolean(loginForm.formState.errors.mfaCode)}
                      aria-describedby={loginForm.formState.errors.mfaCode ? 'login-mfa-hint login-mfa-error' : 'login-mfa-hint'}
                      {...loginForm.register('mfaCode')}
                      className="w-full rounded-xl border border-[#00BCEB]/40 bg-[#061426]/70 py-3 pl-11 pr-4 font-mono-tabular text-sm tracking-[0.24em] text-white outline-none transition focus:border-[#00BCEB] focus:ring-4 focus:ring-[#00BCEB]/10"
                    />
                  </div>
                  <p id="login-mfa-hint" className="mt-2 text-xs text-slate-400">
                    Enter the 6-digit code from your authenticator app.
                  </p>
                  {loginForm.formState.errors.mfaCode && (
                    <p id="login-mfa-error" className="mt-2 text-xs text-rose-300" role="alert">
                      {loginForm.formState.errors.mfaCode.message}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="hb-login-action inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#00BCEB] px-4 py-3 text-sm font-bold transition hover:bg-[#43d1f4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#75ddf5] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loginForm.formState.isSubmitting ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    <span>{mfaRequired ? 'Verifying identity…' : 'Authenticating…'}</span>
                  </>
                ) : (
                  <span>{mfaRequired ? 'Verify & Access Workspace' : 'Authenticate & Access Workspace'}</span>
                )}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [message, setMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | undefined>();
  const { register, handleSubmit } = useForm<z.infer<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: { email: string }) => {
    const res = await apiRequest<{ devResetToken?: string } | null>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    setMessage(res.message);
    setDevToken(res.data?.devResetToken);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h1 className="font-editorial text-2xl font-semibold">Forgot Password</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <input type="email" placeholder="Account email address" {...register('email')} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-sm font-semibold">
            Request Password Reset
          </button>
        </form>
        {message && <p className="mt-4 text-xs text-slate-600 dark:text-slate-300">{message}</p>}
        {devToken && (
          <div className="mt-3 p-3 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono-tabular break-all">
            Dev reset token: {devToken}
          </div>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const { register, handleSubmit } = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const onSubmit = async (values: z.infer<typeof resetPasswordSchema>) => {
    setErr(null);
    try {
      const res = await apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify(values) });
      setMsg(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Reset failed');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h1 className="font-editorial text-2xl font-semibold">Reset Password</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <input placeholder="Reset token" {...register('token')} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm font-mono-tabular" />
          <div className="relative">
            <input type={showPassword ? 'text' : 'password'} placeholder="New password (12+ characters)" {...register('password')} className="w-full px-3.5 py-2.5 pr-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
            <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide new password' : 'Show new password'} className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="relative">
            <input type={showConfirmation ? 'text' : 'password'} placeholder="Confirm new password" {...register('confirmPassword')} className="w-full px-3.5 py-2.5 pr-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm" />
            <button type="button" onClick={() => setShowConfirmation((visible) => !visible)} aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'} className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500">
              {showConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-sm font-semibold">
            Update Password
          </button>
        </form>
        {msg && <p className="mt-4 text-xs text-[#16865D]">{msg}</p>}
        {err && <p className="mt-4 text-xs text-rose-600">{err}</p>}
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const res = await apiRequest('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
      setMsg(res.message);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Verification failed');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h1 className="font-editorial text-2xl font-semibold">Account Verification</h1>
        <form onSubmit={handleVerify} className="mt-5 space-y-4">
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Verification token" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#071324] text-sm font-mono-tabular" />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-[#00BCEB] text-white dark:text-[#071324] text-sm font-semibold">
            Verify Account
          </button>
        </form>
        {msg && <p className="mt-4 text-xs text-[#16865D]">{msg}</p>}
        {err && <p className="mt-4 text-xs text-rose-600">{err}</p>}
      </div>
    </div>
  );
}
