import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

const TIME_SLOTS = [
  { time: '09:00', youHours: '1 h', partnerHours: '3 h', pct: 25 },
  { time: '09:30', youHours: '1.5 h', partnerHours: '2.5 h', pct: 37.5 },
  { time: '10:00', youHours: '2 h', partnerHours: '2 h', pct: 50 },
  { time: '10:30', youHours: '2.5 h', partnerHours: '1.5 h', pct: 62.5 },
  { time: '11:00', youHours: '3 h', partnerHours: '1 h', pct: 75 },
];

export const SplitShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const { splitHandoverTime, setSplitHandoverTime, splitPartner, setSplitPartner, showToast } =
    useApp();
  const [partnerSheet, setPartnerSheet] = useState(false);

  const slot = TIME_SLOTS.find((s) => s.time === splitHandoverTime) ?? TIME_SLOTS[2];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Split shift" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          SHARE ONE SPOT
        </h1>
        <p className="mt-2 text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
          Valea Morilor cleanup
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Sat, 19 Dec  ·  08:00 – 12:00
        </p>

        {/* Handover time selector */}
        <p className="mt-7 text-[13px] font-semibold text-[#102D24]">
          Handover time
        </p>
        <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {TIME_SLOTS.map((opt) => {
            const active = opt.time === splitHandoverTime;
            return (
              <motion.button
                key={opt.time}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setSplitHandoverTime(opt.time)}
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
            <p className="text-[12px] font-semibold text-[#52665D]">You</p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              08:00 – {slot.time}   ·   {slot.youHours}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">
              Partner ({splitPartner})
            </p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {slot.time} – 12:00   ·   {slot.partnerHours}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <Icon name="qr_code_scanner" size={22} className="shrink-0 text-[#00543B]" />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">One spot, two passes</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              The coordinator scans each pass twice.
            </p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => setPartnerSheet(true)}>
            Choose partner
          </Button>
        </div>
      </main>

      <BottomSheet
        open={partnerSheet}
        onClose={() => setPartnerSheet(false)}
        title="CHOOSE PARTNER"
      >
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {['Lia D.', 'Elena R.', 'Sofia R.', 'Luca S.'].map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                setSplitPartner(name);
                setPartnerSheet(false);
                showToast(`Split invite sent to ${name}!`);
              }}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Available {slot.time} – 12:00
                </p>
              </div>
              <span className="rounded-full bg-[#E3F5CE] px-3 py-1.5 text-[12px] font-bold text-[#00543B]">
                Invite
              </span>
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
