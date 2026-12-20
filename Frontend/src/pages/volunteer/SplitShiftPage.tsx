import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

const TIME_SLOTS = [
  { time: '09:00', youHours: '1 h', partnerHours: '3 h', pct: 25 },
  { time: '09:30', youHours: '1.5 h', partnerHours: '2.5 h', pct: 37.5 },
  { time: '10:00', youHours: '2 h', partnerHours: '2 h', pct: 50 },
  { time: '10:30', youHours: '2.5 h', partnerHours: '1.5 h', pct: 62.5 },
  { time: '11:00', youHours: '3 h', partnerHours: '1 h', pct: 75 },
];

export const SplitShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    shifts,
    volunteers,
    profiles,
    splitHandoverTime,
    setSplitHandoverTime,
    splitPartner,
    setSplitPartner,
    pushNotification,
    showToast,
  } = useApp();
  const { t, translateShiftRole, localizeShift } = useI18n();
  const [partnerSheet, setPartnerSheet] = useState(false);

  const rawShift = shifts.find((s) => s.eventId === 'valea-morilor' && s.role === 'Logistics') ?? shifts[0];
  const logisticsShift = rawShift ? localizeShift(rawShift) : undefined;
  const allowSplit = rawShift ? rawShift.allowSplit : true;
  const slot = TIME_SLOTS.find((s) => s.time === splitHandoverTime) ?? TIME_SLOTS[2];
  const partnerCandidates = volunteers
    .filter((v) => v.name !== profiles.volunteer.name && v.shortName !== 'Artiom C.')
    .slice(0, 5);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('chat.splitShift')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('split.title')}
        </h1>
        <p className="mt-2 text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
          {t('auth.heroEventTitle')}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {logisticsShift?.date ?? 'Sat, 19 Dec'}  ·  08:00 – 12:00
        </p>

        <p className="mt-7 text-[13px] font-semibold text-[#102D24]">
          {t('split.handoverTime')}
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
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.you')}</p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              08:00 – {slot.time}   ·   {slot.youHours}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">
              {t('split.partnerLabel', { name: splitPartner })}
            </p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {slot.time} – 12:00   ·   {slot.partnerHours}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <Icon name="qr_code_scanner" size={22} className="shrink-0 text-[#00543B]" />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">{t('split.oneSpotTitle')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {t('split.oneSpotDesc')}
            </p>
          </div>
        </div>

        {!allowSplit && (
          <div className="mt-5 flex items-start gap-2.5 rounded-[18px] border border-[#FECACA] bg-[#FEF2F2] p-4">
            <Icon name="block" size={20} className="shrink-0 text-[#B42318]" />
            <div>
              <p className="text-[14px] font-bold text-[#B42318]">{t('split.disabledTitle')}</p>
              <p className="text-[12px] font-medium text-[#7F1D1D]">
                {t('split.disabledDesc', { role: logisticsShift?.role ?? translateShiftRole('Logistics') })}
              </p>
            </div>
          </div>
        )}

        <div className="mt-auto pt-8 flex flex-col gap-2.5">
          <Button variant="primary" disabled={!allowSplit} onClick={() => setPartnerSheet(true)}>
            {t('split.choosePartner')}
          </Button>
          {!allowSplit && (
            <Button variant="outline" onClick={() => navigate('/volunteer/swap-shift')}>
              {t('split.openSwap')}
            </Button>
          )}
        </div>
      </main>

      <BottomSheet
        open={partnerSheet}
        onClose={() => setPartnerSheet(false)}
        title={t('split.sheetTitle')}
      >
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {partnerCandidates.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setSplitPartner(v.shortName);
                setPartnerSheet(false);
                pushNotification(
                  'coordinator',
                  t('toast.notifSplitTitle', { name: profiles.volunteer.name }),
                  t('toast.notifSplitBody', {
                    time: slot.time,
                    partner: v.shortName,
                    role: logisticsShift?.role ?? translateShiftRole('Logistics'),
                  }),
                  '/coordinator/chat/artiom',
                  'call_split'
                );
                showToast(t('toast.splitInviteSent', { name: v.shortName }));
              }}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {t('split.availableWindow', {
                    role: translateShiftRole(v.preferredRole),
                    time: slot.time,
                  })}
                </p>
              </div>
              <span className="rounded-full bg-[#E3F5CE] px-3 py-1.5 text-[12px] font-bold text-[#00543B]">
                {t('common.invite')}
              </span>
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
