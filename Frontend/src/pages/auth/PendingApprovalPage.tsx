import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { AuthLayout } from './AuthLayout';

export const PendingApprovalPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const role = params.get('role') === 'coordinator' ? 'coordinator' : 'organizer';

  const steps = [
    {
      icon: 'check_circle',
      title: 'Request submitted',
      desc: 'Your request went to the lead organizer.',
      active: true,
    },
    {
      icon: 'hourglass_top',
      title: 'Pending review',
      desc: 'The lead organizer checks your role.',
      active: true,
    },
    {
      icon: 'dashboard',
      title: 'Sign in after approval',
      desc: `Open your ${role} dashboard.`,
      active: false,
    },
  ];

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <div className="flex flex-1 flex-col px-5 pb-8 pt-6 md:p-0">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className="mb-6 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]"
        >
          <Icon name="mark_email_read" size={30} />
        </motion.div>

        <h1 className="font-display mb-3 text-[38px] leading-[1.05] text-[#102D24]">
          REQUEST SENT
        </h1>
        <p className="mb-8 text-[15px] leading-relaxed font-medium text-[#52665D]">
          Your request for {role} access is waiting for approval.
        </p>

        <div className="flex flex-col">
          {steps.map((step, i) => (
            <div key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
              {i < steps.length - 1 && (
                <div className="absolute left-[19px] top-[42px] bottom-2 w-px bg-[#DDE8DF]" />
              )}
              <div
                className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${
                  step.active
                    ? 'bg-[#E3F5CE] text-[#00543B]'
                    : 'bg-[#F3F8F0] text-[#52665D]'
                }`}
              >
                <Icon name={step.icon} size={20} filled={i === 0} />
              </div>
              <div className="pt-0.5">
                <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {step.title}
                </p>
                <p className="mt-0.5 text-[14px] font-medium text-[#52665D]">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-10">
          <Button variant="primary" size="lg" onClick={() => navigate('/login')}>
            Back to sign in
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
};
