import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { api, imageUrl } from '../../lib/api';
import { fmtDate, fmtRange, isoDay } from '../../lib/format';
import { tr } from '../../i18n/tr';

interface PublicEvent {
  event: string; first_shift: string; last_shift: string; open_spots: number; total_hours: string;
  image: string | null; place: string | null;
}

const isSameDay = (e: PublicEvent) => isoDay(e.first_shift) === isoDay(e.last_shift);

interface AuthLayoutProps {
  onLogoClick?: () => void;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ onLogoClick, children }) => {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  useEffect(() => {
    api<{ events: PublicEvent[] }>('/public/events').then((r) => setEvents(r.events)).catch(() => {});
  }, []);
  const next = events.find((e) => new Date(e.last_shift) > new Date());
  const hours = Math.round(events.reduce((n, e) => n + Number(e.total_hours), 0));

  return (
  <PageTransition className="flex flex-col md:grid md:min-h-[100dvh] md:grid-cols-12 md:bg-[#F3F8F0]">
    {/* Mobile-only header */}
    <BrandHeader
      showDot
      onLogoClick={onLogoClick}
      right={<LanguageSwitcher variant="compact" layoutId="lang-auth-mobile" />}
    />

    {/* Desktop Left Editorial Brand Panel */}
    <div className="hidden md:flex md:col-span-6 lg:col-span-7 md:flex-col md:justify-between bg-[#00543B] p-10 lg:p-14 text-white relative overflow-hidden">
      {/* Decorative Ambient Shapes */}
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.16, 0.24, 0.16] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#E3F5CE]"
      />
      <motion.div
        animate={{ scale: [1, 1.05, 1], opacity: [0.12, 0.2, 0.12] }}
        transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-[#E3F5CE]"
      />

      <div className="relative z-10 inline-flex items-baseline gap-1.5">
        <button
          type="button"
          onClick={onLogoClick}
          className="inline-flex items-baseline gap-1.5 cursor-pointer"
        >
          <span className="font-display font-logo text-[36px] leading-none text-white">
            RELAY
          </span>
          <span className="h-[8px] w-[8px] rounded-full bg-[#E3F5CE]" />
        </button>
      </div>

      <div className="relative z-10 my-8 max-w-[520px]">
        <h2 className="font-display text-[44px] lg:text-[56px] leading-[1.02] text-white">
          {tr('COORDINATE SHIFTS.')}
          <br />
          <span className="text-[#E3F5CE]">{tr('MOBILIZE COMMUNITIES.')}</span>
        </h2>
        <p className="mt-4 max-w-[440px] text-[15px] leading-relaxed font-medium text-white/80">
          {tr('One platform for volunteers, organizers, and coordinators to plan shifts, communicate in real time, and track every hour of community impact.')}
        </p>

        {/* Next published event */}
        {next && <div className="relative mt-7 overflow-hidden rounded-[26px] border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
          <div className="relative h-[190px] w-full overflow-hidden rounded-[20px]">
            <img
              src={imageUrl(next.image || '/images/valea-morilor.png')}
              alt=""
              className="h-full w-full object-cover object-top"
            />
            <span className="absolute right-3 top-3 rounded-full bg-[#E3F5CE] px-3 py-1.5 text-[11px] font-bold text-[#102D24]">
              {fmtDate(next.first_shift)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between px-1 pb-1">
            <div>
              <p className="text-[16px] font-bold text-white">{next.event}</p>
              <p className="text-[13px] font-medium text-white/75">
                {[isSameDay(next) && fmtRange(next.first_shift, next.last_shift), next.place].filter(Boolean).join('  ·  ')}
              </p>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-[#E3F5CE]">
              {next.open_spots ? tr('{0} open spots', next.open_spots) : tr('Full')}
            </span>
          </div>
        </div>}
      </div>

      {/* Bottom Stat Pills */}
      <div className="relative z-10 flex flex-wrap gap-2.5">
        {[
          ...(hours ? [{ icon: 'groups', label: tr('{0} volunteer hours', hours) }] : []),
          { icon: 'location_on', label: tr('Chișinău') },
          { icon: 'schedule', label: tr('Live shift coverage') },
        ].map((pill) => (
          <div
            key={pill.label}
            className="inline-flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-[13px] font-semibold text-white backdrop-blur-sm border border-white/15"
          >
            <Icon name={pill.icon} size={17} className="text-[#E3F5CE]" />
            <span>{pill.label}</span>
          </div>
        ))}
      </div>
    </div>

    {/* Right Auth Form Panel */}
    <div className="flex flex-1 flex-col md:col-span-6 lg:col-span-5 md:items-center md:justify-center md:p-8 lg:p-10">
      <div className="hidden md:flex md:w-full md:max-w-[440px] md:justify-end md:mb-3">
        <LanguageSwitcher variant="compact" layoutId="lang-auth-desktop" />
      </div>
      <div className="flex flex-1 flex-col w-full md:flex-none md:max-w-[440px] md:rounded-[32px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:shadow-[0_24px_60px_-28px_rgba(16,45,36,0.16)]">
        {children}
      </div>
    </div>
  </PageTransition>
  );
};
