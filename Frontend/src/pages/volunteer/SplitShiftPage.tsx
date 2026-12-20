import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { NotConnected } from '../../components/ui/Empty';
import { fmtMinutes, fmtTime } from '../../lib/format';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const SplitShiftPage: React.FC = () => {
  const { upcoming } = useApp();
  const { shift } = upcoming[0];
  const [pick, setPick] = useState(2);

  const start = shift.startsAt ? +new Date(shift.startsAt) : 0;
  const total = shift.endsAt ? (+new Date(shift.endsAt) - start) / 60_000 : 0;
  const slots = [25, 37.5, 50, 62.5, 75].map((pct) => ({
    pct,
    time: fmtTime(new Date(start + total * pct * 600).toISOString()),
    youHours: fmtMinutes((total * pct) / 100),
    partnerHours: fmtMinutes((total * (100 - pct)) / 100),
  }));
  const slot = slots[pick];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Split shift')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('SHARE ONE SPOT')}
        </h1>
        <p className="mt-2 text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
          {shift.eventTitle}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>

        {/* Handover time selector */}
        <p className="mt-7 text-[13px] font-semibold text-[#102D24]">
          {tr('Handover time')}
        </p>
        <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {slots.map((opt, i) => {
            const active = i === pick;
            return (
              <motion.button
                key={opt.pct}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setPick(i)}
                className={`h-[44px] shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00543B] text-white'
                    : 'bg-[#F3F8F0] text-[#102D24] border border-[#DDE8DF]'
                }`}
              >
                {opt.time}
              </motion.button>
            );
          })}
        </div>

        {/* Visual split bar */}
        <div className="relative mt-7 h-[19px] flex items-center">
          <div className="h-[10px] w-full overflow-hidden rounded-full bg-[#E3F5CE]">
            <motion.div
              animate={{ width: `${slot.pct}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              className="h-full rounded-l-full bg-[#00543B]"
            />
          </div>
          <motion.div
            animate={{ left: `${slot.pct}%` }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="absolute top-0 h-[19px] w-[3px] -translate-x-1/2 rounded-full bg-[#102D24]"
          />
        </div>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('You')}</p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {shift.startTime} – {slot.time}   ·   {slot.youHours}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">
              {tr('Partner')}
            </p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {slot.time} – {shift.endTime}   ·   {slot.partnerHours}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <Icon name="qr_code_scanner" size={22} className="shrink-0 text-[#00543B]" />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">{tr('One spot, two passes')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {tr('The coordinator scans each pass twice.')}
            </p>
          </div>
        </div>

        <NotConnected>{tr('You can plan a split here, but partner invites aren’t available yet. Agree it with your coordinator for now.')}</NotConnected>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled>
            {tr('Choose partner')}
          </Button>
        </div>
      </main>

    </PageTransition>
  );
};
