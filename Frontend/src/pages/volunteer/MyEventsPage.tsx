import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import { api } from '../../lib/api';
import { fmtMinutes } from '../../lib/format';
import type { ShiftItem } from '../../data/types';
import { LeaveSheet } from '../shared/account';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const MyEventsPage: React.FC = () => {
  const navigate = useNavigate();
  const { events, upcoming, completed, act, shifts, myRequests, splits } = useApp();
  const waiting = shifts.filter((s) => !s.ended && myRequests.get(s.id) === 'pending');
  const splitAsks = splits.filter((s) => !s.shared && !s.mine).length;
  const [toolsOpen, setToolsOpen] = useState(false);
  const [leaving, setLeaving] = useState<ShiftItem | null>(null);

  const [primary, ...later] = upcoming;
  const eventOf = (id: string) => events.find((e) => e.id === id)!;
  const ev = primary && eventOf(primary.shift.eventId);

  const handleConfirm = () =>
    act(
      () => api(`/me/shifts/${primary.shift.id}/confirm`, { method: 'PUT', body: { coming: !primary.confirmed } }),
      primary.confirmed ? tr('Confirmation cleared') : tr('Attendance confirmed!')
    );

  const canGiveUp = !!primary?.shift.startsAt && new Date(primary.shift.startsAt) > new Date();
  const toolsList = !primary ? [] : [
    {
      icon: 'swap_horiz',
      title: tr('Swap shift'),
      desc: tr('Trade it for someone else’s'),
      to: `/volunteer/swap-shift?shift=${primary.shift.id}`,
    },
    {
      icon: 'call_split',
      title: tr('Split shift'),
      desc: tr('Share one spot with a partner'),
      to: `/volunteer/split-shift?shift=${primary.shift.id}`,
    },
    {
      icon: 'chat',
      title: tr('Message coordinator'),
      desc: `${primary.shift.coordinator || tr('No coordinator yet')}  ·  ${primary.shift.role}`,
      to: `/volunteer/chat/${primary.shift.coordinatorId ?? ''}`,
    },
    {
      icon: 'help',
      title: tr('Request help'),
      desc: tr('Report an issue or ask for backup'),
      to: '/volunteer/help',
    },
  ];

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader title={tr('MY EVENTS')} right={<span className="text-[14px] font-semibold text-[#52665D]">{tr('Upcoming')}</span>} />

      <main className="px-5 md:mx-auto md:max-w-[1080px] md:px-8 md:py-8">
        <div className="mb-6 hidden items-baseline justify-between md:flex">
          <h1 className="font-display text-[36px] leading-none text-[#102D24] md:text-[40px]">
            {tr('MY EVENTS')}
          </h1>
          <span className="text-[14px] font-semibold text-[#52665D]">{tr('Upcoming')}</span>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="lg:col-span-7">
            {splitAsks > 0 && (
              <button type="button" onClick={() => navigate('/volunteer/split-shift')}
                className="mb-3 flex w-full items-center justify-between rounded-[20px] bg-[#E3F5CE] p-4 text-left text-[14px] font-bold text-[#102D24] cursor-pointer">
                {tr('Someone wants to share a shift with you')}
                <Icon name="chevron_right" size={22} />
              </button>
            )}
            {/* Featured Upcoming Shift */}
            {!primary && (
              <Empty title={tr('No upcoming shifts')}>
                <button type="button" onClick={() => navigate('/volunteer')} className="-my-2.5 py-2.5 font-bold text-[#00543B] cursor-pointer">{tr('Find an event')}</button>
              </Empty>
            )}
            {primary && <div className="overflow-hidden rounded-[24px] border border-[#DDE8DF] bg-white p-3.5 md:p-5">
              <div className="relative h-[107px] w-full overflow-hidden rounded-[18px] md:h-[200px]">
                <img src={ev.image} alt={ev.title} className="h-full w-full object-cover object-top" />
                {primary.confirmed && (
                  <span className="absolute right-2.5 top-2.5 flex h-[34px] items-center rounded-full bg-[#E3F5CE] px-3 text-[12px] font-bold text-[#00543B] shadow-sm md:hidden">
                    {tr('Confirmed ✓')}
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-[21px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[24px]">
                {ev.title}
              </h2>
              <p className="mt-0.5 text-[14px] font-medium text-[#52665D]">
                {primary.shift.date}  ·  {primary.shift.startTime} – {primary.shift.endTime}  ·  {primary.shift.role}
              </p>

              {primary.part && <p className="mt-0.5 text-[14px] font-bold text-[#00543B]">{tr('Your part: {0}', primary.part)}</p>}

              <div className="mt-3 border-t border-[#DDE8DF] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#52665D]">
                  {tr('Location')}
                </p>
                <p className="mt-0.5 text-[14px] font-semibold text-[#102D24]">
                  {ev.meetingPoint}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Button
                  size="md"
                  variant="primary"
                  onClick={() => navigate(`/volunteer/qr/${primary.shift.id}`)}
                >
                  {tr('Show QR pass')}
                </Button>
                <Button size="md" variant="outline" className="md:hidden"
                  onClick={() => navigate(`/volunteer/event/${primary.shift.eventId}?shift=${primary.shift.id}`)}>
                  {tr('View details')}
                </Button>
                <Button
                  size="md"
                  className={primary.confirmed ? 'max-md:hidden' : 'max-md:col-span-2'}
                  variant={primary.confirmed ? 'lime' : 'outline'}
                  onClick={handleConfirm}
                >
                  {primary.confirmed ? tr('Confirmed ✓') : tr('Confirm I’m coming')}
                </Button>
              </div>
              {canGiveUp && (
                <Button size="sm" variant="danger" className="mt-2.5" onClick={() => setLeaving(primary.shift)}>{tr('Leave shift')}</Button>
              )}
            </div>}

            {later.map(({ shift, part }) => (
              <button
                key={shift.id}
                type="button"
                onClick={() => navigate(`/volunteer/event/${shift.eventId}?shift=${shift.id}`)}
                className="mt-3 flex w-full items-center justify-between rounded-[20px] border border-[#DDE8DF] bg-white p-4 text-left cursor-pointer"
              >
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{shift.eventTitle}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{shift.date}  ·  {part ?? `${shift.startTime} – ${shift.endTime}`}  ·  {shift.role}</p>
                </div>
                <Icon name="chevron_right" size={22} className="text-[#102D24]" />
              </button>
            ))}

            {waiting.map((s) => (
              <button key={s.id} type="button" onClick={() => navigate(`/volunteer/event/${s.eventId}?shift=${s.id}`)}
                className="mt-3 flex w-full items-center justify-between rounded-[20px] border border-dashed border-[#CDDCCF] bg-[#F3F8F0] p-4 text-left cursor-pointer">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{s.eventTitle}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{s.date}  ·  {s.startTime} – {s.endTime}  ·  {s.role}</p>
                  <p className="text-[12px] font-bold text-[#00543B]">{tr('Waiting for approval')}</p>
                </div>
                <Icon name="chevron_right" size={22} className="text-[#102D24]" />
              </button>
            ))}

            {/* Mobile Shift Tools Trigger */}
            {primary && <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => setToolsOpen(true)}
              className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-[#F3F8F0] p-4 text-left cursor-pointer border border-[#DDE8DF] lg:hidden"
            >
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="handyman" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {tr('Shift tools')}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {tr('Swap, messages and help')}
                </p>
              </div>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </motion.button>}

            {/* Completed Section */}
            <div className="mt-7 md:rounded-[24px] md:border md:border-[#DDE8DF] md:bg-white md:p-5">
              <h3 className="font-display mb-3 text-[22px] leading-none text-[#102D24]">
                {tr('COMPLETED')}
              </h3>
              {completed.length === 0 && (
                <p className="border-t border-[#DDE8DF] py-3.5 text-[13px] font-medium text-[#52665D]">{tr('Shifts you finish show up here.')}</p>
              )}
              {completed.map(({ shift, minutes }) => (
                <div key={shift.id} className="flex items-center gap-3.5 border-t border-[#DDE8DF] py-3.5">
                  <img src={eventOf(shift.eventId).image} alt="" className="h-[70px] w-[70px] shrink-0 rounded-[18px] object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[16px] font-bold leading-tight tracking-[-0.02em] text-[#102D24]">{shift.eventTitle}</p>
                    <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{shift.date}  ·  {fmtMinutes(minutes)}</p>
                  </div>
                  <Button size="sm" variant="outline" fullWidth={false}
                    onClick={() => navigate(`/volunteer/event/${shift.eventId}?shift=${shift.id}`)}>
                    {tr('View details')}
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Inline Shift Tools Panel */}
          {primary && <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-8 rounded-[28px] border border-[#DDE8DF] bg-white p-6">
            <h2 className="font-display text-[24px] leading-none text-[#102D24]">
              {tr('SHIFT TOOLS')}
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              {tr('Manage your upcoming shift with quick actions')}
            </p>
            <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF]">
              {toolsList.map((tool) => (
                <button
                  key={tool.title}
                  type="button"
                  onClick={() => navigate(tool.to)}
                  className="flex items-center gap-3.5 py-4 text-left hover:bg-[#F3F8F0]/70 rounded-[16px] px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                    <Icon name={tool.icon} size={21} />
                  </div>
                  <div className="flex-1">
                    <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                      {tool.title}
                    </p>
                    <p className="text-[13px] font-medium text-[#52665D]">{tool.desc}</p>
                  </div>
                  <Icon name="chevron_right" size={21} className="text-[#102D24]" />
                </button>
              ))}
            </div>
          </aside>}
        </div>
      </main>

      <LeaveSheet shift={leaving} onClose={() => setLeaving(null)} />
      <BottomSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title={tr('SHIFT TOOLS')}
      >
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {toolsList.map((tool) => (
            <button
              key={tool.title}
              type="button"
              onClick={() => {
                setToolsOpen(false);
                navigate(tool.to);
              }}
              className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name={tool.icon} size={20} />
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {tool.title}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">{tool.desc}</p>
              </div>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
