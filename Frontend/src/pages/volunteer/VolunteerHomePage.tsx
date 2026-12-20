import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const VolunteerHomePage: React.FC = () => {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop(1024);
  const { events, profiles, notifications } = useApp();
  const { t, localizeEvent } = useI18n();
  const [onlyWithFriends, setOnlyWithFriends] = useState(false);
  const [selectedPin, setSelectedPin] = useState<string | undefined>();

  const publishedEvents = events.filter((e) => e.published).map(localizeEvent);
  const visibleEvents = onlyWithFriends
    ? publishedEvents.filter((e) => e.withFriends)
    : publishedEvents;
  const volAge = profiles.volunteer.age;
  const unreadCount = notifications.filter((n) => n.audience === 'volunteer' && !n.read).length;

  return (
    <PageTransition className="pb-28 md:pb-10">
      <BrandHeader
        right={
          <>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setOnlyWithFriends((p) => !p)}
              className={`h-[38px] rounded-full px-3.5 text-[12px] font-bold tracking-[-0.02em] transition-colors cursor-pointer sm:px-4 sm:text-[13px] ${
                onlyWithFriends
                  ? 'bg-[#00543B] text-white'
                  : 'bg-[#E3F5CE] text-[#102D24]'
              }`}
            >
              {t('vol.withFriends')}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate('/volunteer/notifications')}
              aria-label={t('nav.inbox')}
              className="relative flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] cursor-pointer"
            >
              <Icon name="notifications" size={21} />
              {unreadCount > 0 && (
                <span className="absolute right-[1px] top-0 h-[10px] w-[10px] rounded-full border-[1.5px] border-white bg-[#00543B]" />
              )}
            </motion.button>
          </>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        {/* Desktop Header Row */}
        <div className="mb-6 hidden md:flex md:items-center md:justify-between">
          <div>
            <h1 className="font-display text-[40px] leading-none text-[#102D24]">
              {t('vol.allEvents')}
            </h1>
            <p className="mt-1.5 text-[14px] font-medium text-[#52665D]">
              {t('vol.discoverSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setOnlyWithFriends((p) => !p)}
              className={`h-[42px] rounded-full px-5 text-[13px] font-bold tracking-[-0.02em] transition-colors cursor-pointer ${
                onlyWithFriends
                  ? 'bg-[#00543B] text-white'
                  : 'bg-[#E3F5CE] text-[#102D24] hover:bg-[#d5efb8]'
              }`}
            >
              {t('vol.withFriends')}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate('/volunteer/notifications')}
              aria-label={t('nav.inbox')}
              className="relative inline-flex h-[42px] items-center gap-2 rounded-full border border-[#102D24] bg-white px-4 text-[13px] font-bold text-[#102D24] hover:bg-[#F3F8F0] transition-colors cursor-pointer"
            >
              <Icon name="notifications" size={19} />
              <span>{t('nav.inbox')}{unreadCount > 0 ? ` · ${unreadCount}` : ''}</span>
              {unreadCount > 0 && <span className="h-[8px] w-[8px] rounded-full bg-[#00543B]" />}
            </motion.button>
          </div>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Interactive Chișinău schematic map */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-1 lg:col-span-7 lg:mt-0 lg:rounded-[28px] lg:border lg:border-[#DDE8DF] lg:bg-white lg:p-4"
          >
            <ChisinauMap
              height={isDesktop ? 460 : 231}
              pins={visibleEvents.map((ev) => ({
                id: ev.id,
                label: ev.title,
                icon: ev.mapPin.icon,
                color: ev.mapPin.color,
                x: ev.mapPin.x,
                y: ev.mapPin.y,
              }))}
              selectedPinId={selectedPin}
              onSelectPin={(id) => {
                setSelectedPin(id);
                navigate(`/volunteer/event/${id}`);
              }}
            />
          </motion.div>

          {/* Events Panel */}
          <div className="lg:col-span-5 lg:rounded-[28px] lg:border lg:border-[#DDE8DF] lg:bg-white lg:p-6">
            <div className="mb-3 mt-5 flex items-baseline justify-between gap-2 md:mt-0">
              <h2 className="font-display text-[34px] leading-none text-[#102D24] md:text-[26px]">
                <span className="md:hidden">{t('vol.allEvents')}</span>
                <span className="hidden md:inline">{t('vol.nearbyShifts')}</span>
              </h2>
              <span className="shrink-0 text-[14px] font-semibold text-[#52665D]">
                {t('vol.nearbyCount', { n: visibleEvents.length })}
              </span>
            </div>

            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              {visibleEvents.map((ev, idx) => (
                <motion.button
                  key={ev.id}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.25 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => navigate(`/volunteer/event/${ev.id}`)}
                  className="flex w-full items-center gap-3.5 py-3.5 text-left hover:bg-[#F3F8F0]/60 md:rounded-[16px] md:px-2 md:-mx-2 transition-colors cursor-pointer"
                >
                  <img
                    src={ev.image}
                    alt={ev.title}
                    className="h-[88px] w-[88px] shrink-0 rounded-[21px] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                      {ev.title}
                    </p>
                    <p className="mt-1 text-[12px] font-medium text-[#52665D]">
                      {ev.dateShort}  ·  {ev.timeRange}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#102D24]">
                          {t('vol.ofMaxVolunteers', { reg: ev.registered, max: ev.max })}
                        </p>
                        <CapacityBar
                          current={ev.registered}
                          max={ev.max}
                          className="mt-1.5 w-[118px]"
                        />
                      </div>
                      {ev.ageRestriction && (
                        <span
                          className={`inline-flex h-[30px] shrink-0 items-center justify-center rounded-full px-2.5 text-[11px] font-bold ${
                            ev.ageRestriction === '18+' && volAge < 18
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-[#E3F5CE] text-[#102D24]'
                          }`}
                        >
                          {ev.ageRestriction === '18+' && volAge < 18
                            ? t('vol.restricted18')
                            : ev.ageRestriction}
                        </span>
                      )}
                    </div>
                  </div>
                  <Icon name="north_east" size={21} className="shrink-0 text-[#102D24]" />
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
