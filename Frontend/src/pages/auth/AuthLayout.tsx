import React from 'react';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { tr } from '../../i18n/tr';

interface AuthLayoutProps {
  onLogoClick?: () => void;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ onLogoClick, children }) => (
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
      </div>

      {/* Bottom Stat Pills */}
      <div className="relative z-10 flex flex-wrap gap-2.5">
        {[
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
