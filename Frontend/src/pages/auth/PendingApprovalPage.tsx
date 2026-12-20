import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { AuthLayout } from './AuthLayout';
import { HOME } from '../../data/types';
import { supabase } from '../../lib/supabase';
import { useApp } from '../../store/AppContext';

export const PendingApprovalPage: React.FC = () => {
  const navigate = useNavigate();
  const { me, refresh, signOut, showToast } = useApp();
  const role = me.accessRequest?.role ?? 'organizer';
  const reviewer = role === 'coordinator' ? 'an organizer' : 'a platform admin';

  // The role sits in the session token, so ask for a new one.
  const checkAgain = async () => {
    const { data } = await supabase.auth.refreshSession();
    await refresh();
    const now = (data.user?.app_metadata.role ?? 'volunteer') as keyof typeof HOME;
    if (now === 'volunteer') showToast('Still waiting for approval');
    else navigate(HOME[now]);
  };

  const steps = [
    {
      icon: 'check_circle',
      title: 'Request submitted',
      desc: `Your request went to ${reviewer}.`,
      active: true,
    },
    {
      icon: 'hourglass_top',
      title: 'Pending review',
      desc: 'They check who you are and what you asked for.',
      active: true,
    },
    {
      icon: 'dashboard',
      title: 'Check back after approval',
      desc: `Open your ${role} dashboard.`,
      active: false,
    },
  ];

  return (
    <AuthLayout>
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
          <div className="flex flex-col gap-2.5">
            <Button variant="primary" size="lg" onClick={checkAgain}>Check again</Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/volunteer')}>Continue as volunteer</Button>
            <Button variant="outline" size="lg" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};
