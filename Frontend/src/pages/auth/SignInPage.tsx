import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';

type DemoRole = 'volunteer' | 'organizer' | 'coordinator';

const ROLE_META: Record<DemoRole, { email: string; tagline: string; home: string }> = {
  volunteer: {
    email: 'volunteer@example.com',
    tagline: 'Find events, join shifts and track your hours.',
    home: '/volunteer',
  },
  organizer: {
    email: 'organizer@example.com',
    tagline: 'Create events and assign volunteers.',
    home: '/organizer',
  },
  coordinator: {
    email: 'coordinator@example.com',
    tagline: 'Check in volunteers and manage your shifts.',
    home: '/coordinator',
  },
};

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { setCurrentRole, accountPasswords, showToast } = useApp();
  const [role, setRole] = useState<DemoRole>('volunteer');
  const [email, setEmail] = useState(ROLE_META.volunteer.email);
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');

  const handleRoleChange = (next: DemoRole) => {
    setRole(next);
    setEmail(ROLE_META[next].email);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = accountPasswords[email.toLowerCase()];
    if (expected && password !== expected && password !== '••••••••••') {
      setError('Incorrect password. Try resetting your password.');
      return;
    }
    setError('');
    setCurrentRole(role);
    showToast(`Signed in as ${role}`);
    navigate(ROLE_META[role].home);
  };

  return (
    <AuthLayout>
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0"
      >
        <h1 className="font-display mb-7 text-[38px] leading-[1.05] text-[#102D24]">
          SIGN IN
        </h1>

        <p className="mb-2.5 text-[14px] font-semibold text-[#102D24]">
          Choose a demo role
        </p>
        <SegmentedControl
          layoutId="auth-role-switch"
          value={role}
          onChange={handleRoleChange}
          options={[
            { value: 'volunteer', label: 'Volunteer' },
            { value: 'organizer', label: 'Organizer' },
            { value: 'coordinator', label: 'Coordinator' },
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
            {ROLE_META[role].tagline}
          </motion.p>
        </AnimatePresence>

        <div className="flex flex-col gap-4">
          <Input
            label="Email address"
            icon="mail"
            type="email"
            authBorder
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Password"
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
              Forgot password?
            </button>
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-10">
          <Button type="submit" variant="primary" size="lg">
            Sign in
          </Button>
          <button
            type="button"
            onClick={() => navigate(`/signup?role=${role}`)}
            className="h-[50px] w-full text-[15px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer"
          >
            Create an account
          </button>

          {/* Clean subtle utility links for the remaining final-page roles/public view */}
          <div className="mt-3 flex items-center justify-center gap-4 border-t border-[#DDE8DF] pt-4 text-[12px] font-semibold text-[#52665D]">
            <button
              type="button"
              onClick={() => {
                setCurrentRole('admin');
                navigate('/admin');
              }}
              className="hover:text-[#00543B] cursor-pointer"
            >
              Platform Admin
            </button>
            <span className="h-3 w-px bg-[#DDE8DF]" />
            <button
              type="button"
              onClick={() => navigate('/s/valea-morilor')}
              className="hover:text-[#00543B] cursor-pointer"
            >
              Public Schedule
            </button>
          </div>
        </div>
      </form>
    </AuthLayout>
  );
};
