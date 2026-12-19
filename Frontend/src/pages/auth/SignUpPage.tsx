import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { AuthLayout } from './AuthLayout';
import { useApp } from '../../store/AppContext';

type SignupRole = 'volunteer' | 'organizer' | 'coordinator';

const ROLE_DESC: Record<SignupRole, string> = {
  volunteer: 'Find events, join shifts and track your hours.',
  organizer: 'Create events and assign volunteers. A lead organizer must approve your request.',
  coordinator: 'Check in volunteers and manage your shifts. A lead organizer must approve your request.',
};

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setCurrentRole, showToast } = useApp();
  const initialRole = (params.get('role') as SignupRole) || 'volunteer';
  const [role, setRole] = useState<SignupRole>(
    ['volunteer', 'organizer', 'coordinator'].includes(initialRole) ? initialRole : 'volunteer'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');

  const needsApproval = role !== 'volunteer';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (needsApproval) {
      navigate(`/pending-approval?role=${role}`);
    } else {
      setCurrentRole('volunteer');
      showToast('Account created — welcome to Relay!');
      navigate('/volunteer');
    }
  };

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col px-5 pb-8 pt-2 md:p-0">
        <h1 className="font-display mb-6 text-[38px] leading-[1.05] text-[#102D24]">
          CREATE ACCOUNT
        </h1>

        <p className="mb-2.5 text-[14px] font-semibold text-[#102D24]">
          Choose your role
        </p>
        <SegmentedControl
          layoutId="signup-role-switch"
          value={role}
          onChange={setRole}
          options={[
            { value: 'volunteer', label: 'Volunteer' },
            { value: 'organizer', label: 'Organizer' },
            { value: 'coordinator', label: 'Coordinator' },
          ]}
        />

        <p className="mt-3 mb-5 text-[13px] leading-snug font-medium text-[#52665D]">
          {ROLE_DESC[role]}
        </p>

        <div className="flex flex-col gap-3.5">
          <Input
            label="Full name"
            placeholder="First and last name"
            authBorder
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="Email address"
            type="email"
            placeholder="you@example.com"
            authBorder
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Password"
            type="password"
            placeholder="Create a password"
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
                  label="Organization"
                  placeholder="Organization name"
                  authBorder
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  required={needsApproval}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-8">
          <Button type="submit" variant="primary" size="lg">
            {needsApproval ? 'Request access' : 'Create account'}
          </Button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="h-[48px] w-full text-[15px] font-bold tracking-[-0.02em] text-[#102D24] underline underline-offset-4 cursor-pointer"
          >
            Already registered? Sign in
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
