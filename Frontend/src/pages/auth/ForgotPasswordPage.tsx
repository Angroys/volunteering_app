import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { supabase } from '../../lib/supabase';
import { authErrorText } from '../../lib/authErrors';
import { useApp } from '../../store/AppContext';
import { AuthLayout } from './AuthLayout';
import { tr } from '../../i18n/tr';

/**
 * Signed out: asks for an email and sends a link back here. The link signs the
 * person in, and signed in this page sets the new password.
 */
export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { status, showToast } = useApp();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('error_description') ? tr('That link has expired. Ask for a new one.') : '');

  if (status === 'loading') return null;
  const signedIn = status !== 'signed-out';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signedIn && password !== repeat) return setError(tr('The passwords don’t match.'));
    setBusy(true);
    setError('');
    const { error } = signedIn
      ? await supabase.auth.updateUser({ password })
      : await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/forgot-password` });
    setBusy(false);
    if (error) return setError(authErrorText(error));
    if (!signedIn) return setSentTo(email.trim());
    showToast(tr('Password changed'));
    navigate('/login');
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-3 text-[36px] leading-[1.05] text-[#102D24]">
          {signedIn ? tr('NEW PASSWORD') : tr('RESET PASSWORD')}
        </h1>
        <p className="mb-6 text-[14px] leading-relaxed font-medium text-[#52665D]">
          {signedIn ? tr('Choose the password you’ll sign in with from now on.')
            : sentTo ? tr('If {0} has an account, a reset link is on its way. Open it on this device.', sentTo)
            : tr('Type your account email and we’ll send you a link.')}
        </p>
        <div className="flex flex-col gap-3.5">
          {signedIn ? (
            <>
              <Input label={tr('New password')} icon="lock" type="password" autoComplete="new-password" authBorder
                value={password} onChange={(e) => setPassword(e.target.value)} required />
              <Input label={tr('Repeat new password')} icon="lock" type="password" autoComplete="new-password" authBorder
                value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
            </>
          ) : !sentTo && (
            <Input label={tr('Email address')} icon="mail" type="email" autoComplete="email" authBorder
              value={email} onChange={(e) => setEmail(e.target.value)} required />
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-[#B91C1C]">{tr(error)}</p>}
        <div className="mt-auto flex flex-col gap-2 pt-8">
          {(signedIn || !sentTo) && (
            <Button type="submit" size="lg" disabled={busy}>{signedIn ? tr('Change password') : tr('Send reset link')}</Button>
          )}
          <button type="button" onClick={() => navigate('/login')}
            className="h-[46px] w-full text-[14px] font-bold text-[#102D24] underline underline-offset-4 cursor-pointer">
            {signedIn ? tr('Back to Relay') : tr('Back to sign in')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
