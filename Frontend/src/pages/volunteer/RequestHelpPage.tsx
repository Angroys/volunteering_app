import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const RequestHelpPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast, pushNotification, profiles } = useApp();
  const { t, translateShiftRole } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);

  const helpOptions = [
    { id: 'problem', icon: 'report_problem', title: t('help.problemTitle'), desc: t('help.problemDesc') },
    { id: 'help', icon: 'support_agent', title: t('help.askTitle'), desc: t('help.askDesc') },
    { id: 'more', icon: 'group_add', title: t('help.moreTitle'), desc: t('help.moreDesc') },
  ];

  const coordFirst = profiles.coordinator.name.split(' ')[0];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('myEvents.toolHelpTitle')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('help.title')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {t('auth.heroEventTitle')}
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {helpOptions.map((opt) => {
            const active = selected === opt.id;
            return (
              <motion.button
                key={opt.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => {
                  setSelected(opt.id);
                  pushNotification(
                    'coordinator',
                    `${opt.title} · ${profiles.volunteer.name}`,
                    t('toast.notifHelpBody', { desc: opt.desc }),
                    '/coordinator/chat/artiom',
                    opt.icon
                  );
                  showToast(t('toast.requestSentCoord', { title: opt.title }));
                }}
                className={`flex items-center gap-3.5 py-5 text-left transition-colors cursor-pointer ${
                  active ? 'bg-[#E3F5CE]/40 -mx-5 px-5' : ''
                }`}
              >
                <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={opt.icon} size={20} />
                </div>
                <div className="flex-1">
                  <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                    {opt.title}
                  </p>
                  <p className="text-[13px] font-medium text-[#52665D]">{opt.desc}</p>
                </div>
                <Icon
                  name={active ? 'check_circle' : 'chevron_right'}
                  size={21}
                  className={active ? 'text-[#00543B]' : 'text-[#102D24]'}
                  filled={active}
                />
              </motion.button>
            );
          })}
        </div>

        <div className="mt-6 rounded-[20px] bg-[#F3F8F0] p-4">
          <p className="text-[12px] font-semibold text-[#52665D]">{t('help.yourCoord')}</p>
          <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
            {profiles.coordinator.shortName}  ·  {translateShiftRole('Logistics')}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/volunteer/chat/coordinator')}>
            {t('help.messageCoord', { name: coordFirst })}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
