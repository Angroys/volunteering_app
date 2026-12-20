import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

const HELP_OPTIONS = [
  { id: 'problem', icon: 'report_problem', title: 'Report a problem', desc: 'Equipment or access issue' },
  { id: 'help', icon: 'support_agent', title: 'Ask for help', desc: 'Get support from your coordinator' },
  { id: 'more', icon: 'group_add', title: 'More volunteers', desc: 'Request extra hands at your station' },
];

export const RequestHelpPage: React.FC = () => {
  const navigate = useNavigate();
  const { upcoming, act } = useApp();
  const { shift } = upcoming[0];
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Request help')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('WHAT DO YOU NEED?')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {shift.eventTitle}
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {HELP_OPTIONS.map((opt) => {
            const active = selected === opt.id;
            return (
              <motion.button
                key={opt.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={async () => {
                  const ok = await act(
                    () => api('/me/help', { body: { shift_id: shift.id, topic: opt.title } }),
                    tr('Request sent: {0}', tr(opt.title))
                  );
                  if (ok) setSelected(opt.id);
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
                    {tr(opt.title)}
                  </p>
                  <p className="text-[13px] font-medium text-[#52665D]">{tr(opt.desc)}</p>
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
          <p className="text-[12px] font-semibold text-[#52665D]">{tr('Your coordinator')}</p>
          <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
            {shift.coordinator || tr('Not assigned yet')}  ·  {shift.role}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={!shift.coordinatorId} onClick={() => navigate(`/volunteer/chat/${shift.coordinatorId}`)}>
            {tr('Message {0}', shift.coordinator.split(' ')[0] || tr('coordinator'))}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
