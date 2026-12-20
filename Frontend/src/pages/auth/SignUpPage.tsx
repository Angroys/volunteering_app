import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { api, ApiError } from '../../lib/api';
import { keptFriendToken } from '../../lib/friendLink';
import { supabase } from '../../lib/supabase';
import { alreadyRegistered, authErrorText } from '../../lib/authErrors';
import { tr } from '../../i18n/tr';

type SignupRole = 'volunteer' | 'organizer' | 'coordinator';

const ROLE_DESC: Record<SignupRole, string> = {
  volunteer: 'Find events, join shifts and track your hours.',
  organizer: 'Create events and assign volunteers. A platform admin must approve your request.',
  coordinator: 'Check in volunteers and manage your shifts. An organizer must approve your request.',
};

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = (params.get('role') as SignupRole) || 'volunteer';
  const [role, setRole] = useState<SignupRole>(
    ['volunteer', 'organizer', 'coordinator'].includes(initialRole) ? initialRole : 'volunteer'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [age, setAge] = useState('');
  // From the letter to imported people. The token proves the address is theirs.
  const invite = params.get('invite');
  const [invited, setInvited] = useState<'checking' | 'yes' | 'no' | 'failed'>(invite ? 'checking' : 'no');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const checkInvite = useCallback(() => {
    if (!invite) return;
    setInvited('checking');
    api<{ email: string; name: string }>(`/public/invites/${encodeURIComponent(invite)}`)
      .then((r) => { setEmail(r.email); setFullName(r.name); setRole('volunteer'); setInvited('yes'); })
      .catch((e) => setInvited(e instanceof ApiError && e.status === 404 ? 'no' : 'failed'));
  }, [invite]);
  useEffect(checkInvite, [checkInvite]);

  const needsApproval = role !== 'volunteer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        // The server reads these on first sign-in. A requested role only files
        // a request; it never grants anything.
        data: {
          full_name: fullName.trim(),
          consent: String(consent),
          // Opened from a friend's link: AppContext accepts it on the first sign-in, on any device.
          ...(keptFriendToken() ? { friend_link: keptFriendToken() } : {}),
          ...(needsApproval ? { requested_role: role, organization: organization.trim() } : { age, ...(invited === 'yes' ? { invite } : {}) }),
        },
      },
    });
    setBusy(false);
    if (error && !alreadyRegistered(error)) setError(authErrorText(error));
    else navigate(data.session ? '/login' : `/login?confirm=${encodeURIComponent(email.trim())}`);
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-6 text-[38px] leading-[1.05] text-[#102D24]">
          {tr('CREATE ACCOUNT')}
        </h1>

        {invited === 'failed' && (
          <div role="alert" className="mb-5 rounded-[18px] bg-[#E3F5CE] p-4 text-[13px] font-semibold leading-snug text-[#102D24]">
            <p>{tr('We couldn’t check your invite link. Try again so your shifts are added to your account.')}</p>
            <Button type="button" size="sm" variant="outline" fullWidth={false} className="mt-3" onClick={checkInvite}>{tr('Try again')}</Button>
          </div>
        )}
        {invite && (invited === 'yes' || invited === 'no') && (
          <p className="mb-5 rounded-[18px] bg-[#E3F5CE] p-4 text-[13px] font-semibold leading-snug text-[#102D24]">
            {invited === 'yes'
              ? tr('You’re on the volunteer list already. Pick a password and your shifts will be here.')
              : tr('This invite link is no longer valid. You can still create an account.')}
          </p>
        )}

        {invited !== 'yes' && <>
        <p className="mb-2.5 text-[14px] font-semibold text-[#102D24]">
          {tr('Choose your role')}
        </p>
        <SegmentedControl
          layoutId="signup-role-switch"
          value={role}
          onChange={setRole}
          options={[
            { value: 'volunteer', label: tr('Volunteer') },
            { value: 'organizer', label: tr('Organizer') },
            { value: 'coordinator', label: tr('Coordinator') },
          ]}
        />

        <p className="mt-3 mb-5 text-[13px] leading-snug font-medium text-[#52665D]">
          {tr(ROLE_DESC[role])}
        </p>
        </>}

        <div className="flex flex-col gap-3.5">
          <Input
            label={tr('Full name')}
            placeholder={tr('First and last name')}
            authBorder
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label={tr('Email address')}
            type="email"
            placeholder="you@example.com"
            authBorder
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={invited === 'yes'}
            required
          />
          <Input
            label={tr('Password')}
            type="password"
            placeholder={tr('Create a password')}
            authBorder
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <AnimatePresence initial={false}>
            {needsApproval && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <Input
                  label={tr('Organization')}
                  placeholder={tr('Organization name')}
                  authBorder
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  required={needsApproval}
                />
              </motion.div>
            )}
          </AnimatePresence>
          {!needsApproval && (
            <Input label={tr('Age')} type="number" min={10} max={99} placeholder={tr('Some events have an age limit')} authBorder
              value={age} onChange={(e) => setAge(e.target.value)} />
          )}
        </div>

        <label className="mt-4 flex items-start gap-3 text-[13px] font-medium text-[#52665D] cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            required
            className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#00543B]"
          />
          <span>{tr('I agree that Relay stores my name and contact details so event teams can organize shifts.')}</span>
        </label>
        {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-[#B91C1C]">{tr(error)}</p>}

        <div className="mt-auto flex flex-col gap-2 pt-8">
          <Button type="submit" variant="primary" size="lg" disabled={busy || invited === 'checking' || invited === 'failed'}>
            {needsApproval ? tr('Request access') : tr('Create account')}
          </Button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="h-[48px] w-full text-[15px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer"
          >
            {tr('Already registered? Sign in')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
