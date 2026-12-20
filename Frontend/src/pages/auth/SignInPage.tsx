import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

type DemoRole = 'volunteer' | 'organizer' | 'coordinator';

const ROLE_META: Record<DemoRole, { email: string; home: string }> = {
  volunteer: { email: 'volunteer@example.com', home: '/volunteer' },
  organizer: { email: 'organizer@example.com', home: '/organizer' },
  coordinator: { email: 'coordinator@example.com', home: '/coordinator' },
};

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { setCurrentRole, accountPasswords, showToast } = useApp();
  const { t, translateUserRole } = useI18n();
  const [role, setRole] = useState<DemoRole>('volunteer');
  const [email, setEmail] = useState(ROLE_META.volunteer.email);
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');

  const roleTaglines: Record<DemoRole, string> = {
    volunteer: t('auth.roleTaglineVol'),
    organizer: t('auth.roleTaglineOrg'),
    coordinator: t('auth.roleTaglineCoord'),
  };

  const handleRoleChange = (next: DemoRole) => {
    setRole(next);
    setEmail(ROLE_META[next].email);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = accountPasswords[email.toLowerCase()];
    if (expected && password !== expected && password !== '••••••••••') {
      setError(t('auth.incorrectPassword'));
      return;
    }
    setError('');
    setCurrentRole(role);
    showToast(t('toast.signedInAs', { role: translateUserRole(role) }));
    navigate(ROLE_META[role].home);
  };

  return (
    <AuthLayout>
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0"
      >
        <h1 className="font-display mb-7 text-[38px] leading-[1.05] text-[#102D24]">
          {t('auth.signInTitle')}
        </h1>

        <p className="mb-2.5 text-[14px] font-semibold text-[#102D24]">
          {t('auth.chooseDemoRole')}
        </p>
        <SegmentedControl
          layoutId="auth-role-switch"
          value={role}
          onChange={handleRoleChange}
          options={[
            { value: 'volunteer', label: t('common.volunteer') },
            { value: 'organizer', label: t('common.organizer') },
            { value: 'coordinator', label: t('common.coordinator') },
          ]}
        />

        <AnimatePresence mode="wait">
          <motion.p
            key={role}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="mt-3 mb-7 text-[14px] font-medium text-[#52665D]"
          >
            {roleTaglines[role]}
          </motion.p>
        </AnimatePresence>

        <div className="flex flex-col gap-4">
          <Input
            label={t('common.email')}
            icon="mail"
            type="email"
            authBorder
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label={t('auth.password')}
            icon="lock"
            type="password"
            authBorder
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error || undefined}
            required
          />
          <div className="-mt-1 flex justify-end">
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="text-[13px] font-bold text-[#00543B] hover:underline cursor-pointer"
            >
              {t('auth.forgotPassword')}
            </button>
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-10">
          <Button type="submit" variant="primary" size="lg">
            {t('auth.signInBtn')}
          </Button>
          <button
            type="button"
            onClick={() => navigate(`/signup?role=${role}`)}
            className="h-[50px] w-full text-[15px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer"
          >
            {t('auth.createAccountLink')}
          </button>

          <div className="mt-3 flex items-center justify-center gap-4 border-t border-[#DDE8DF] pt-4 text-[12px] font-semibold text-[#52665D]">
            <button
              type="button"
              onClick={() => {
                setCurrentRole('admin');
                navigate('/admin');
              }}
              className="hover:text-[#00543B] cursor-pointer"
            >
              {t('common.admin')}
            </button>
            <span className="h-3 w-px bg-[#DDE8DF]" />
            <button
              type="button"
              onClick={() => navigate('/s/valea-morilor')}
              className="hover:text-[#00543B] cursor-pointer"
            >
              {t('nav.publicSchedule')}
            </button>
          </div>
        </div>
      </form>
    </AuthLayout>
  );
};
