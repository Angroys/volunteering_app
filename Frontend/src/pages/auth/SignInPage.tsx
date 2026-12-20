import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { HOME, type UserRole } from '../../data/types';
import { api } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { authErrorText } from '../../lib/authErrors';
import { RANK, useApp } from '../../store/AppContext';
import { AuthLayout } from './AuthLayout';
import { tr } from '../../i18n/tr';

const ErrorText: React.FC<{ children: string }> = ({ children }) =>
  children ? <p role="alert" className="mt-3 text-[13px] font-semibold text-[#B91C1C]">{tr(children)}</p> : null;

const linkClass =
  'h-[50px] w-full text-[15px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer';

/** Admins need an authenticator code. The first time, they set one up here. */
const MfaStep: React.FC = () => {
  const { refresh, signOut } = useApp();
  const [factorId, setFactorId] = useState('');
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (error) return setError(authErrorText(error));
      if (data.totp[0]) return setFactorId(data.totp[0].id);
      // Half-finished setups block a new one.
      for (const f of data.all) await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (cancelled) return;
      const enrolled = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Relay', friendlyName: `Relay ${Date.now()}` });
      if (cancelled) return;
      if (enrolled.error) return setError(authErrorText(enrolled.error));
      setFactorId(enrolled.data.id);
      setSetup({ qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret });
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) setError(authErrorText(error));
    else await refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
      <h1 className="font-display mb-3 text-[38px] leading-[1.05] text-[#102D24]">{tr('ADMIN CODE')}</h1>
      <p className="mb-5 text-[14px] font-medium text-[#52665D]">
        {setup ? tr('Scan this with your authenticator app, then type the code it shows.') : tr('Type the code from your authenticator app.')}
      </p>
      {setup && (
        <div className="mb-5">
          <img src={setup.qr} alt={tr('Authenticator setup code')} className="h-[180px] w-[180px]" />
          <p className="mt-2 break-all text-[12px] font-medium text-[#52665D]">{setup.secret}</p>
        </div>
      )}
      <Input label={tr('6-digit code')} inputMode="numeric" autoComplete="one-time-code" authBorder value={code}
        onChange={(e) => setCode(e.target.value)} required />
      <ErrorText>{error}</ErrorText>
      <div className="mt-auto flex flex-col gap-2 pt-10">
        <Button type="submit" disabled={!factorId}>{tr('Continue')}</Button>
        <button type="button" onClick={signOut} className={linkClass}>{tr('Sign out')}</button>
      </div>
    </form>
  );
};

/** The page somebody asked for before signing in, if it is one of ours and their role opens it. */
const asked = (state: unknown, role: UserRole) => {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from !== 'string') return null;
  const area = from.match(/^\/(volunteer|coordinator|organizer|admin)(?=[/?#]|$)/)?.[1] as UserRole | undefined;
  return area && RANK[role] >= RANK[area] ? from : null;
};

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const confirmEmail = params.get('confirm');
  const { status, me } = useApp();
  const [email, setEmail] = useState(confirmEmail ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [publicSlug, setPublicSlug] = useState<string | null>(null);

  useEffect(() => {
    api<{ events: { slug: string; last_shift: string | null }[] }>('/public/events')
      .then(({ events }) => {
        const next = events.find((e) => e.last_shift && new Date(e.last_shift) > new Date()) ?? events[events.length - 1];
        setPublicSlug(next?.slug ?? null);
      })
      .catch(() => {});
  }, []);

  if (status === 'ready') {
    const waiting = me.role === 'volunteer' && me.accessRequest?.status === 'pending';
    return <Navigate to={asked(state, me.role) ?? (waiting ? '/pending-approval' : HOME[me.role])} replace />;
  }
  if (status === 'mfa') return <AuthLayout><MfaStep /></AuthLayout>;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(authErrorText(error));
  };

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-3 text-[38px] leading-[1.05] text-[#102D24]">{tr('SIGN IN')}</h1>
        <p className="mb-7 text-[14px] font-medium text-[#52665D]">
          {confirmEmail
            ? tr('Check {0}. A new account gets a link to confirm the email. If you already had one, sign in.', confirmEmail)
            : tr('Find events, join shifts and track your hours.')}
        </p>

        <div className="flex flex-col gap-4">
          <Input label={tr('Email address')} icon="mail" type="email" autoComplete="email" authBorder value={email}
            onChange={(e) => setEmail(e.target.value)} required />
          <Input label={tr('Password')} icon="lock" type="password" autoComplete="current-password" authBorder value={password}
            onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <button type="button" onClick={() => navigate('/forgot-password')}
          className="mt-3 self-end text-[13px] font-bold text-[#00543B] hover:underline cursor-pointer">
          {tr('Forgot password?')}
        </button>
        <ErrorText>{error}</ErrorText>

        <div className="mt-auto flex flex-col gap-2 pt-10">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>{tr('Sign in')}</Button>
          <button type="button" onClick={() => navigate('/signup')} className={linkClass}>{tr('Create an account')}</button>
          {publicSlug && (
            <div className="mt-3 flex justify-center border-t border-[#DDE8DF] pt-4 text-[12px] font-semibold text-[#52665D]">
              <button type="button" onClick={() => navigate(`/s/${publicSlug}`)} className="hover:text-[#00543B] cursor-pointer">
                {tr('Public Schedule')}
              </button>
            </div>
          )}
        </div>
      </form>
    </AuthLayout>
  );
};
