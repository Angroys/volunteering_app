import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { PageTransition } from '../../components/ui/Overlays';
import { fmtAvailability, fmtMinutes, initials } from '../../lib/format';
import { AccountActions } from '../shared/account';
import { certificates } from './CertificatesPage';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const VolunteerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { me, events, completed, myShifts, friends, friendRequests, eventsTogether, signOut } = useApp();
  const { minutes, eventCount, items } = certificates(myShifts, eventsTogether);
  const earned = items.filter((c) => c.earned).length;

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/volunteer/notifications')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="notifications" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[960px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('PROFILE')}
        </h1>

        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[20px] font-bold text-white">
            {initials(me.name)}
          </div>
          <div className="min-w-0 break-words">
            <p className="text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
              {me.name}
            </p>
            <p className="text-[14px] font-medium text-[#52665D]">
              {me.email}
            </p>
            <p className="mt-0.5 text-[12px] font-semibold text-[#00543B]">
              {me.slots.length ? tr('Free {0}', fmtAvailability(me.slots)) : tr('Add the times you’re free')}
            </p>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-6 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[26px] leading-none text-[#102D24]">
              {fmtMinutes(minutes)}
            </p>
            <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{tr('Hours')}</p>
          </div>
          <div>
            <p className="font-display text-[26px] leading-none text-[#102D24]">{eventCount}</p>
            <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{tr('Events')}</p>
          </div>
          <div>
            <p className="font-display text-[26px] leading-none text-[#102D24]">
              {friends.length}
            </p>
            <p className="mt-1 text-[12px] font-semibold text-[#52665D]">{tr('Friends')}</p>
          </div>
        </div>

        {/* Menu Rows */}
        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {[
            {
              icon: 'workspace_premium',
              title: tr('Certificates'),
              desc: tr('Hours and events'),
              badge: tr('{0} earned', earned),
              to: '/volunteer/certificates',
            },
            {
              icon: 'group',
              title: tr('Friends'),
              desc: tr('Requests and events together'),
              badge: friendRequests.length ? tr('{0} waiting', friendRequests.length) : '',
              to: '/volunteer/friends',
            },
          ].map((item) => (
            <motion.button
              key={item.title}
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => navigate(item.to)}
              className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name={item.icon} size={20} />
              </div>
              <div className="flex-1">
                <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {item.title}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">{item.desc}</p>
              </div>
              <span className="text-[13px] font-bold text-[#00543B]">{item.badge}</span>
              <Icon name="chevron_right" size={21} className="text-[#102D24]" />
            </motion.button>
          ))}
        </div>

        {/* Event History */}
        <div className="mb-3 mt-6 flex items-baseline justify-between">
          <h2 className="font-display text-[22px] leading-none text-[#102D24]">
            {tr('EVENT HISTORY')}
          </h2>
          <button
            type="button"
            onClick={() => navigate('/volunteer/my-events')}
            className="-my-2.5 py-2.5 text-[13px] font-bold text-[#00543B] cursor-pointer"
          >
            {tr('See all')}
          </button>
        </div>

        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {completed.length === 0 && <p className="py-3 text-[13px] font-medium text-[#52665D]">{tr('No finished shifts yet.')}</p>}
          {completed.slice(0, 3).map(({ shift, minutes }) => ({
            id: shift.id,
            title: shift.eventTitle,
            meta: `${shift.date}  ·  ${fmtMinutes(minutes)}`,
            image: events.find((e) => e.id === shift.eventId)?.image,
          })).map((h) => (
            <div key={h.id} className="flex items-center gap-3.5 py-3">
              <img
                src={h.image}
                alt={h.title}
                className="h-[68px] w-[68px] rounded-[16px] object-cover"
              />
              <div>
                <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {h.title}
                </p>
                <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{h.meta}</p>
              </div>
            </div>
          ))}
        </div>

        <LanguageSwitcher variant="card" layoutId="lang-vol-profile" className="mt-7" />

        <AccountActions />
        <div className="mt-2.5 md:hidden">
          <Button variant="outline" onClick={signOut}>
            {tr('Sign out')}
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};
