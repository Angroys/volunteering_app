import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { AuthLayout } from './AuthLayout';
import { useI18n } from '../../i18n/I18nContext';

export const PendingApprovalPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { t, translateUserRole } = useI18n();
  const role = params.get('role') === 'coordinator' ? 'coordinator' : 'organizer';
  const roleLabel = translateUserRole(role);

  const steps = [
    {
      icon: 'check_circle',
      title: t('auth.stepSubmittedTitle'),
      desc: role === 'organizer' ? t('auth.stepSubmittedDescOrg') : t('auth.stepSubmittedDescCoord'),
      active: true,
    },
    {
      icon: 'hourglass_top',
      title: t('auth.stepPendingTitle'),
      desc: role === 'organizer' ? t('auth.stepPendingDescOrg') : t('auth.stepPendingDescCoord'),
      active: true,
    },
    {
      icon: 'dashboard',
      title: t('auth.stepSignInTitle'),
      desc: t('auth.stepSignInDesc', { role: roleLabel }),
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
          {t('auth.requestSentTitle')}
        </h1>
        <p className="mb-8 text-[15px] leading-relaxed font-medium text-[#52665D]">
          {t('auth.requestSentDesc', { role: roleLabel })}
        </p>

        <div className="flex flex-col">
          {steps.map((step, i) => (
            <div key={step.icon} className="relative flex gap-4 pb-6 last:pb-0">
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
            {t('auth.backToSignIn')}
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
};
