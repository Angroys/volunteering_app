import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { fmtMinutes } from '../../lib/format';
import type { MyAssignment } from '../../data/types';
import { useApp } from '../../store/AppContext';
import { tr, trLanguage } from '../../i18n/tr';

export const certificates = (myShifts: MyAssignment[], together: number) => {
  const done = myShifts.filter((m) => m.checkOut);
  const minutes = done.reduce((n, m) => n + m.minutes, 0);
  const eventCount = new Set(done.map((m) => m.shift.eventId)).size;
  const hours = (goal: number) => ({
    id: `h${goal}`,
    title: tr('{0} volunteer hours', goal),
    subtitle: minutes >= goal * 60 ? tr('{0} logged', fmtMinutes(minutes)) : tr('{0} to go', fmtMinutes(goal * 60 - minutes)),
    earned: minutes >= goal * 60,
    progressPct: Math.min(100, (minutes / (goal * 60)) * 100),
  });
  const events = {
    id: 'e3', title: tr('3 completed events'), subtitle: tr('{0} attended', eventCount),
    earned: eventCount >= 3, progressPct: Math.min(100, (eventCount / 3) * 100),
  };
  const friends = (goal: number) => ({
    id: `f${goal}`,
    title: goal === 1 ? tr('1 event with a friend') : tr('{0} events with friends', goal),
    subtitle: together >= goal ? tr('You went together') : tr('{0} of {1} so far', together, goal),
    earned: together >= goal,
    progressPct: Math.min(100, (together / goal) * 100),
  });
  return { minutes, eventCount, items: [hours(10), events, hours(25), ...[1, 5, 10, 25].map(friends)] };
};

export const CertificatesPage: React.FC = () => {
  const navigate = useNavigate();
  const { me, myShifts, eventsTogether } = useApp();
  const { minutes, eventCount, items } = certificates(myShifts, eventsTogether);
  const [certModal, setCertModal] = useState(false);

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar title={tr('Certificates')} onBack={() => navigate('/volunteer/profile')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[920px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('ACHIEVEMENTS')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {tr('Based on completed events and QR scans. An event with friends counts when you both checked in.')}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((cert) => (
            <motion.div
              key={cert.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-[22px] border p-4 ${
                cert.earned
                  ? 'border-[#DDE8DF] bg-[#E3F5CE]/65'
                  : 'border-[#DDE8DF] bg-[#F3F8F0]'
              }`}
            >
              <div className={`flex items-start justify-between gap-2 ${trLanguage() === 'en' ? '' : 'lg:flex-col'}`}>
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full ${
                      cert.earned
                        ? 'bg-[#00543B] text-white'
                        : 'bg-white text-[#52665D]'
                    }`}
                  >
                    <Icon
                      name={cert.earned ? 'verified' : 'lock'}
                      size={20}
                      filled={cert.earned}
                    />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                      {cert.earned ? tr('Verified achievement') : tr('In progress')}
                    </p>
                    <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                      {cert.title}
                    </p>
                    <p className="text-[13px] font-medium text-[#52665D]">
                      {cert.subtitle}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={cert.earned ? 'checked-in' : 'pending'}>
                  {cert.earned ? tr('Earned') : tr('Locked')}
                </StatusBadge>
              </div>
              <div className="mt-3 h-[5px] w-full overflow-hidden rounded-full bg-white/80">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${cert.progressPct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className="h-full rounded-full bg-[#00543B]"
                />
              </div>
            </motion.div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={minutes === 0} onClick={() => setCertModal(true)}>
            {minutes === 0 ? tr('Finish a shift first') : tr('Generate certificate')}
          </Button>
        </div>
        </div>
      </main>

      <BottomSheet
        open={certModal}
        onClose={() => setCertModal(false)}
        title={tr('CERTIFICATE')}
      >
        <div id="certificate" className="rounded-[24px] border-2 border-[#00543B] bg-[#F3F8F0] p-6 text-center">
          <span className="font-display font-logo text-[22px] text-[#00543B]">RELAY</span>
          <p className="mt-3 text-[12px] font-bold uppercase tracking-widest text-[#52665D]">
            {tr('Certificate of Volunteering')}
          </p>
          <p className="font-display mt-2 text-[30px] leading-tight text-[#102D24]">
            {me.name.toUpperCase()}
          </p>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {tr('Completed')} <strong>{eventCount === 1 ? tr('{0} event', eventCount) : tr('{0} events', eventCount)}</strong> {tr('and logged')} <strong>{fmtMinutes(minutes)}</strong> {tr('of volunteering, counted from QR scans.')}
          </p>
          <p className="mt-4 text-[11px] font-semibold text-[#00543B]">
            {tr('ID: RLY-{0} · {1}', me.id.slice(0, 8).toUpperCase(), new Date().toLocaleDateString(trLanguage() === 'en' ? 'en-GB' : trLanguage(), { month: 'short', year: 'numeric' }))}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button
            size="md"
            variant="primary"
            onClick={() => window.print()}
          >
            {tr('Print or save PDF')}
          </Button>
          <Button size="md" variant="outline" onClick={() => setCertModal(false)}>
            {tr('Close')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
