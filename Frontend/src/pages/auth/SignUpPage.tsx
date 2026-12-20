import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { DAYS } from '../../lib/format';
import { supabase } from '../../lib/supabase';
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
  const [days, setDays] = useState<number[]>([]);
  const [from, setFrom] = useState('08:00');
  const [until, setUntil] = useState('16:00');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const needsApproval = role !== 'volunteer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!needsApproval && days.length && until <= from) return setError(tr('“Free until” must be after “Free from”.'));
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
          ...(needsApproval ? { requested_role: role, organization: organization.trim() } : {
            age,
            availability: days.map((weekday) => ({ weekday, start: from, end: until })),
          }),
        },
      },
    });
    setBusy(false);
    if (error) setError(error.message);
    else navigate(data.session ? '/login' : `/login?confirm=${encodeURIComponent(email.trim())}`);
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-6 text-[38px] leading-[1.05] text-[#102D24]">
          {tr('CREATE ACCOUNT')}
        </h1>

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
            <>
              <Input label={tr('Age')} type="number" min={10} max={99} placeholder={tr('Some events have an age limit')} authBorder
                value={age} onChange={(e) => setAge(e.target.value)} />
              <div className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-3.5">
                <p className="text-[13px] font-semibold text-[#102D24]">{tr('When are you free? (optional)')}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {DAYS.map((d, i) => {
                    const on = days.includes(i);
                    return (
                      <button key={d} type="button" aria-pressed={on} aria-label={tr(d)}
                        onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}
                        className={`h-[32px] rounded-full px-3 text-[12px] font-bold cursor-pointer ${on ? 'bg-[#00543B] text-white' : 'bg-white text-[#52665D] border border-[#DDE8DF]'}`}>
                        {tr(d.slice(0, 3))}
                      </button>
                    );
                  })}
                </div>
                {days.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <Input label={tr('Free from')} type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
                    <Input label={tr('Free until')} type="time" required value={until} onChange={(e) => setUntil(e.target.value)} />
                  </div>
                )}
              </div>
            </>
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
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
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
