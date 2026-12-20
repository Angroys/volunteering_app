import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Empty } from '../../components/ui/Empty';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const VolunteerHomePage: React.FC = () => {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop(1024);
  const { events, notifications, friends } = useApp();
  const [params, setParams] = useSearchParams();
  const withFriends = params.has('friends');
  const unread = notifications.some((n) => n.unread);
  const [selectedPin, setSelectedPin] = useState<string | undefined>();

  const going = (eventId: string) => friends.filter((f) => f.shifts.some((s) => s.event_id === eventId)).map((f) => f.name);
  const visibleEvents = events.filter((e) => !e.ended && (!withFriends || going(e.id).length > 0));
  const toggleFriends = () => setParams(withFriends ? {} : { friends: '1' }, { replace: true });

  return (
    <PageTransition className="pb-28 md:pb-10">
      <BrandHeader
        right={
          <>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={toggleFriends}
              aria-pressed={withFriends}
              className={`h-[38px] rounded-full px-4 text-[13px] font-bold tracking-[-0.02em] transition-colors cursor-pointer ${withFriends ? 'bg-[#00543B] text-white' : 'bg-[#E3F5CE] text-[#102D24]'}`}
            >
              {tr('With friends')}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate('/volunteer/notifications')}
              aria-label={tr('Inbox')}
              className="relative flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] cursor-pointer"
            >
              <Icon name="notifications" size={21} />
              {unread && <span className="absolute right-[1px] top-0 h-[10px] w-[10px] rounded-full border-[1.5px] border-white bg-[#00543B]" />}
            </motion.button>
          </>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        {/* Desktop Header Row */}
        <div className="mb-6 hidden md:flex md:items-center md:justify-between">
          <div>
            <h1 className="font-display text-[40px] leading-none text-[#102D24]">
              {tr('ALL EVENTS')}
            </h1>
            <p className="mt-1.5 text-[14px] font-medium text-[#52665D]">
              {tr('Discover volunteer shifts nearby in Chișinău')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={toggleFriends}
              aria-pressed={withFriends}
              className={`h-[42px] rounded-full px-5 text-[13px] font-bold tracking-[-0.02em] transition-colors cursor-pointer ${withFriends ? 'bg-[#00543B] text-white' : 'bg-[#E3F5CE] text-[#102D24] hover:bg-[#d5efb8]'}`}
            >
              {tr('With friends')}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => navigate('/volunteer/notifications')}
              aria-label={tr('Inbox')}
              className="relative inline-flex h-[42px] items-center gap-2 rounded-full border border-[#102D24] bg-white px-4 text-[13px] font-bold text-[#102D24] hover:bg-[#F3F8F0] transition-colors cursor-pointer"
            >
              <Icon name="notifications" size={19} />
              <span>{tr('Inbox')}</span>
              {unread && <span className="h-[8px] w-[8px] rounded-full bg-[#00543B]" />}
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
                lat: ev.lat,
                lng: ev.lng,
                address: ev.street,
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
            {/* Section heading */}
            <div className="mb-3 mt-5 flex items-baseline justify-between md:mt-0">
              <h2 className="font-display text-[34px] leading-none text-[#102D24] md:text-[26px]">
                <span className="md:hidden">{tr('ALL EVENTS')}</span>
                <span className="hidden md:inline">{tr('NEARBY SHIFTS')}</span>
              </h2>
              <span className="text-[14px] font-semibold text-[#52665D]">
                {tr('{0} open', visibleEvents.length)}
              </span>
            </div>

            {/* Events List */}
            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              {visibleEvents.length === 0 && (withFriends
                ? <Empty title={tr('No events with friends yet')}>{tr('You see a friend’s events here once they join one and share it.')}</Empty>
                : <Empty title={tr('No events yet')}>{tr('New events show up here.')}</Empty>)}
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
                      {ev.dateShort}  ·  {ev.totalShifts === 1 ? tr('{0} shift', ev.totalShifts) : tr('{0} shifts', ev.totalShifts)}
                    </p>
                    {going(ev.id).length > 0 && (
                      <p className="mt-0.5 truncate text-[12px] font-semibold text-[#00543B]">{tr('Friends going: {0}', going(ev.id).join(', '))}</p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-semibold text-[#102D24]">
                          {tr('{0} of {1} volunteers', ev.registered, ev.max)}
                        </p>
                        <CapacityBar
                          current={ev.registered}
                          max={ev.max}
                          className="mt-1.5 w-[118px]"
                        />
                      </div>
                      {ev.ageRestriction && (
                        <span className="inline-flex h-[34px] items-center justify-center rounded-full bg-[#E3F5CE] px-3 text-[12px] font-bold text-[#102D24]">
                          {ev.ageRestriction}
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
