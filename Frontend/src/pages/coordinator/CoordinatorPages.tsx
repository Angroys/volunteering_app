import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import { api } from '../../lib/api';
import { initials } from '../../lib/format';
import { MarkButtons, memberTimes, memberTone, ReplacementPage, shiftLine, ShiftPicker, useMyShift } from '../shared/staff';
import { AccountActions, PushToggle } from '../shared/account';
import { countOnSite, useApp } from '../../store/AppContext';
import { useTeamContacts } from './CoordinatorChatPage';
import { tr } from '../../i18n/tr';

export const CoordinatorHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { me, coordinatorEvent, currentShift, nextShift, events, team, notifications, refresh } = useApp();
  const [inboxOpen, setInboxOpen] = useState(false);
  const unread = notifications.filter((n) => n.unread).length;

  const inboxItems = notifications.slice(0, 12).map((n) => ({
    id: n.id,
    icon: n.kind === 'help' ? 'support_agent' : n.kind === 'reminder' ? 'schedule' : 'notifications',
    highlight: n.unread,
    title: n.title,
    meta: [n.body, n.time].filter(Boolean).join(' · '),
    badge: n.unread ? tr('New') : undefined,
    to: n.kind === 'message' ? '/coordinator/chat' : '/coordinator/team',
  }));
  const openItem = (to: string) => {
    if (unread) void api('/me/notifications/read', { method: 'POST' }).then(refresh).catch(() => {});
    setInboxOpen(false);
    navigate(to);
  };

  if (!currentShift) {
    return (
      <PageTransition className="pb-32 md:pb-12">
        <BrandHeader />
        <main className="px-5 md:mx-auto md:max-w-[680px] md:py-8">
          {coordinatorEvent ? (
            <Empty title={tr('No shifts yet')}>{tr('This event has no shifts yet.')}</Empty>
          ) : me.role === 'admin' || me.role === 'organizer' ? (
            <Empty title={tr('Choose an event')}>{tr('Pick it next to “Viewing as” to see its shifts as a coordinator.')}</Empty>
          ) : (
            <Empty title={tr('No shifts assigned to you yet')}>{tr('An organizer picks the coordinator of each shift.')}</Empty>
          )}
        </main>
      </PageTransition>
    );
  }
  const members = team(currentShift.id);
  const presentCount = countOnSite(members);
  const waitingCount = members.filter((v) => v.status === 'Expected').length;
  const ev = events.find((e) => e.id === currentShift.eventId)!;

  return (
    <PageTransition className="pb-32 md:pb-12">
      <BrandHeader
        right={
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setInboxOpen(true)}
            className="h-[38px] rounded-full bg-[#00543B] px-4 text-[13px] font-bold tracking-[-0.02em] text-white cursor-pointer"
          >
            {tr('Inbox · {0}', unread)}
          </motion.button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        <div className="mb-3 flex items-baseline justify-between md:mb-6">
          <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[40px]">
            {currentShift.ended ? tr('LAST SHIFT') : tr('CURRENT SHIFT')}
          </h1>
          <span className="text-[14px] font-bold text-[#52665D]">{currentShift.role}</span>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Left Operations Column */}
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
              <img
                src={ev.image}
                alt={ev.title}
                className="h-full w-full object-cover object-top"
              />
            </div>

            <h2 className="mt-4 text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[28px]">
              {ev.title}
            </h2>
            <p className="mt-1 text-[15px] font-semibold text-[#102D24]">
              {currentShift.date}  ·  {currentShift.startTime} – {currentShift.endTime}
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-[#52665D]">
              <Icon name="location_on" size={18} />
              <span>{ev.meetingPoint}</span>
            </div>

            {/* Live Counters */}
            <button
              type="button"
              onClick={() => navigate('/coordinator/team')}
              className="mt-5 grid w-full grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-4 text-left cursor-pointer md:border-none md:py-0 md:gap-4"
            >
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {members.length}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{tr('Registered')}</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#00543B]">
                  {presentCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{tr('Checked in')}</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {waitingCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{tr('Waiting')}</p>
              </div>
            </button>

            {/* Next Team Handover */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => navigate('/coordinator/handover')}
              className="flex w-full items-center gap-3 border-b border-[#DDE8DF] py-4 text-left cursor-pointer md:mt-5 md:rounded-[20px] md:border md:border-[#DDE8DF] md:bg-[#F3F8F0]/55 md:px-4 md:hover:bg-[#E3F5CE]/45 transition-colors"
            >
              <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="schedule" size={20} />
              </div>
              <div className="flex-1">
                <p className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {tr('Next team')}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {nextShift ? `${nextShift.role}  ·  ${nextShift.startTime} – ${nextShift.endTime}` : tr('No shift after this one')}
                </p>
              </div>
              <span className="text-[13px] font-bold text-[#00543B]">{tr('Handover')}</span>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </motion.button>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button size="md" variant="primary" onClick={() => navigate('/coordinator/team')}>
                {tr('View team')}
              </Button>
              <Button size="md" variant="outline" onClick={() => navigate('/coordinator/replacement')}>
                {tr('Find replacement')}
              </Button>
            </div>
            <Button
              variant="primary"
              className="mt-3 md:bg-[#F3F8F0] md:text-[#52665D] md:border md:border-[#DDE8DF] md:hover:bg-[#E3F5CE]/50"
              onClick={() => navigate('/coordinator/scan')}
            >
              <Icon name="qr_code_scanner" size={19} className="hidden md:inline-flex" />
              <span>{tr('Scan QR pass')}</span>
              <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2.5 py-0.5 text-[10px] font-bold text-[#52665D]">
                {tr('Mobile only')}
              </span>
            </Button>
          </div>

          {/* Desktop Persistent Inline Inbox Card */}
          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-8 rounded-[28px] border border-[#DDE8DF] bg-white p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[24px] leading-none text-[#102D24]">
                {tr('INBOX')}
              </h2>
              <span className="rounded-full bg-[#00543B] px-3 py-1 text-[11px] font-bold text-white">
                {tr('{0} new', unread)}
              </span>
            </div>
            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              {inboxItems.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nothing new.')}</p>}
              {inboxItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item.to)}
                  className="flex w-full items-center gap-3 py-4 text-left hover:bg-[#F3F8F0]/70 rounded-[16px] px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div
                    className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full ${
                      item.highlight
                        ? 'bg-[#E3F5CE] text-[#00543B]'
                        : 'bg-[#F3F8F0] text-[#102D24]'
                    }`}
                  >
                    <Icon name={item.icon} size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-[#102D24]">
                      {item.title}
                    </p>
                    <p className="truncate text-[13px] font-medium text-[#52665D]">
                      {item.meta}
                    </p>
                  </div>
                  {item.badge && (
                    <span className="text-[12px] font-bold text-[#00543B]">
                      {item.badge}
                    </span>
                  )}
                  <Icon name="chevron_right" size={20} className="shrink-0 text-[#102D24]" />
                </button>
              ))}
            </div>
          </aside>
        </div>
      </main>

      <BottomSheet open={inboxOpen} onClose={() => setInboxOpen(false)} title={tr('INBOX')}>
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {inboxItems.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nothing new.')}</p>}
              {inboxItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openItem(item.to)}
              className="flex w-full items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div
                className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${
                  item.highlight
                    ? 'bg-[#E3F5CE] text-[#00543B]'
                    : 'bg-[#F3F8F0] text-[#102D24]'
                }`}
              >
                <Icon name={item.icon} size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[#102D24]">
                  {item.title}
                </p>
                <p className="truncate text-[13px] font-medium text-[#52665D]">
                  {item.meta}
                </p>
              </div>
              {item.badge && (
                <span className="text-[12px] font-bold text-[#00543B]">
                  {item.badge}
                </span>
              )}
              <Icon name="chevron_right" size={20} className="shrink-0 text-[#102D24]" />
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const TeamAttendancePage: React.FC = () => {
  const navigate = useNavigate();
  const { currentShift, team } = useApp();
  const shift = useMyShift(currentShift)!;
  const [query, setQuery] = useState('');
  const reachable = new Set(useTeamContacts().map((c) => c.id));

  const members = team(shift.id);
  const filtered = members.filter((v) => v.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Team attendance')} onBack={() => navigate('/coordinator')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">{tr('MY TEAM')}</h1>
          <span className="text-[14px] font-bold text-[#00543B]">
            {tr('{0} of {1} here', countOnSite(members), members.length)}
          </span>
        </div>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {shiftLine(shift)}
        </p>
        <div className="mt-4"><ShiftPicker value={shift.id} /></div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('Search by name')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {filtered.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody here yet.')}</p>}
          {filtered.map((v) => {
            return (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{memberTimes(v)}</p>
                </div>
                {v.status !== 'Expected' && <StatusBadge tone={memberTone(v)}>{v.status}</StatusBadge>}
                <div className="flex basis-full flex-wrap items-center gap-2 md:basis-auto">
                  <MarkButtons member={v} />
                  {reachable.has(v.id) && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => navigate(`/coordinator/chat/${v.id}`)}
                      aria-label={tr('Message {0}', v.shortName)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#00543B] cursor-pointer"
                    >
                      <Icon name="chat_bubble_outline" size={17} />
                    </motion.button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-6">
          <Button
            size="md"
            variant="primary"
            className="md:bg-[#F3F8F0] md:text-[#52665D] md:border md:border-[#DDE8DF]"
            onClick={() => navigate(`/coordinator/scan?shift=${shift.id}`)}
          >
            <span>{tr('Scan QR')}</span>
            <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
              {tr('Mobile')}
            </span>
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate(`/coordinator/replacement?shift=${shift.id}`)}>
            {tr('Find replacement')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordReplacementPage: React.FC = () => {
  const [params] = useSearchParams();
  const { currentShift, myLed } = useApp();
  const shift = myLed.find((s) => s.id === params.get('shift')) ?? currentShift!;
  const next = shift.id !== currentShift!.id;
  return (
    <ReplacementPage
      key={shift.id}
      shift={shift}
      back={next ? '/coordinator/handover' : '/coordinator'}
      team={next ? '/coordinator/handover' : '/coordinator/team'}
      scan={`/coordinator/scan/replacement?shift=${shift.id}`}
    />
  );
};

export const ShiftHandoverPage: React.FC = () => {
  const navigate = useNavigate();
  const { me, currentShift, nextShift, team, act } = useApp();
  const [view, setView] = useState<'main' | 'extend' | 'incoming'>('main');
  const [until, setUntil] = useState('');
  const current = currentShift!;
  const here = team(current.id).filter((m) => m.status === 'Present' || m.status === 'Late');

  if (view === 'extend') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={tr('Extend shift')} onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('ASK TO STAY')}
          </h1>
          <p className="mt-1 mb-5 text-[14px] font-medium text-[#52665D]">
            {tr('{0} · Shift ends at {1}', current.role, current.endTime)}
          </p>
          <Input label={tr('Stay until')} type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
          <div className="mt-auto pt-8">
            <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
              {current.coordinatorId === me.id
                ? tr('Everyone on this shift gets a notification. They answer you in messages.')
                : tr('Everyone on this shift gets a notification. They can only answer the shift’s own coordinator.')}
            </p>
            <Button
              variant="primary"
              disabled={!until}
              onClick={async () => {
                const ok = await act(
                  () => api('/coordinator/announce', {
                    body: {
                      shift_id: current.id,
                      // Goes to other people in English. The server translates this wording for each reader (notify/text.py).
                      title: `Can you stay until ${until}?`,
                      body: `${current.role} needs more time. Message your coordinator if you can.`,
                    },
                  }),
                  tr('Request sent')
                );
                if (ok) setView('main');
              }}
            >
              {tr('Send request')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  const incoming = nextShift ? team(nextShift.id) : [];
  const incomingHere = countOnSite(incoming);

  if (view === 'incoming' && nextShift) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={tr('Incoming team')} onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('NEXT TEAM')}
          </h1>
          <p className="mt-1 text-[13px] font-medium text-[#52665D]">{shiftLine(nextShift)}</p>

          <div className="mt-4 grid grid-cols-3 gap-3 rounded-[20px] bg-[#F3F8F0] p-4">
            {[
              { label: tr('On site'), value: incomingHere },
              { label: tr('Minimum'), value: nextShift.min },
              { label: tr('Registered'), value: incoming.length },
            ].map((x) => (
              <div key={x.label}>
                <p className="font-display text-[28px] leading-none text-[#102D24]">{x.value}</p>
                <p className="mt-1 text-[12px] font-medium text-[#52665D]">{x.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {incoming.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody has joined this shift yet.')}</p>}
            {incoming.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-2 py-3">
                <span className="min-w-0 flex-1 break-words text-[15px] font-bold text-[#102D24]">{m.shortName}</span>
                {m.status !== 'Expected' && <StatusBadge tone={memberTone(m)}>{m.status}</StatusBadge>}
                <div className="flex basis-full flex-wrap items-center gap-2 md:basis-auto"><MarkButtons member={m} /></div>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-6">
            <Button variant="primary" onClick={() => navigate('/coordinator/scan/incoming')}>
              {tr('Scan next crew')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Shift handover')} onBack={() => navigate('/coordinator')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">{tr('HANDOVER')}</h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {current.role}  ·  {current.date}
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <div className="rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
              {tr('Current team · {0} – {1}', current.startTime, current.endTime)}
            </p>
            <p className="mt-1 text-[18px] font-bold text-[#102D24]">{tr('{0} on site', here.length)}</p>
          </div>
          {nextShift ? (
            <div className="rounded-[20px] border border-[#DDE8DF] bg-[#E3F5CE] p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                  {tr('Next team · {0} – {1}', nextShift.startTime, nextShift.endTime)}
                </p>
                <StatusBadge tone={incomingHere >= nextShift.min ? 'checked-in' : 'error'}>
                  {incomingHere >= nextShift.min ? tr('Ready') : tr('{0} below min', nextShift.min - incomingHere)}
                </StatusBadge>
              </div>
              <p className="mt-1 text-[18px] font-bold text-[#102D24]">
                {tr('{0} of {1} here', incomingHere, incoming.length)}
              </p>
              <p className="mt-0.5 text-[12px] font-medium text-[#52665D]">
                {tr('{0} · {1} · Min {2}', nextShift.role, nextShift.date, nextShift.min)}
              </p>
            </div>
          ) : (
            <p className="rounded-[20px] border border-[#DDE8DF] p-4 text-[14px] font-medium text-[#52665D]">
              {current.coordinatorId === me.id ? tr('You don’t run another shift after this one.') : tr('No shift after this one')}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setView('extend')}
          className="mt-5 flex items-center justify-between rounded-[20px] border border-[#102D24] px-4 py-4 text-left cursor-pointer"
        >
          <div>
            <p className="text-[15px] font-bold text-[#102D24]">
              {tr('Ask the current team to stay')}
            </p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {tr('Extra time requires their consent.')}
            </p>
          </div>
          <Icon name="chevron_right" size={20} className="text-[#102D24]" />
        </button>

        {nextShift && (
          <div className="mt-auto flex flex-col gap-2.5 pt-8">
            <div className="grid grid-cols-2 gap-2.5">
              <Button size="md" variant="primary" onClick={() => navigate('/coordinator/scan/incoming')}>
                {tr('Scan next crew')}
              </Button>
              <Button size="md" variant="outline" onClick={() => navigate(`/coordinator/replacement?shift=${nextShift.id}`)}>
                {tr('Find backup')}
              </Button>
            </div>
            <Button variant="secondary" onClick={() => setView('incoming')}>
              {tr('View incoming team')}
            </Button>
          </div>
        )}
      </main>
    </PageTransition>
  );
};

export const CoordinatorProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { me, myLed, currentShift, signOut } = useApp();
  return (
    <PageTransition className="pb-32 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/coordinator/settings')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="settings" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[860px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">{tr('PROFILE')}</h1>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[19px] font-bold text-white">
            {initials(me.name)}
          </div>
          <div className="min-w-0 break-words">
            <p className="text-[21px] font-bold text-[#102D24]">{me.name}</p>
            <p className="text-[14px] font-medium text-[#52665D]">
              {tr('Coordinator · {0}', me.email)}
            </p>
          </div>
        </div>

        <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
          {tr('ASSIGNED SHIFTS')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {myLed.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('None yet.')}</p>}
          {myLed.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => navigate(s.id === currentShift?.id ? '/coordinator' : `/coordinator/assigned-shift?shift=${s.id}`)}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{s.eventTitle}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{shiftLine(s)}</p>
              </div>
              <StatusBadge tone={s.ended ? 'checked-out' : s.id === currentShift?.id ? 'checked-in' : 'confirmed'}>
                {s.ended ? tr('Done') : s.id === currentShift?.id ? tr('Current') : tr('Next')}
              </StatusBadge>
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF]">
          <button
            type="button"
            onClick={() => navigate('/coordinator/scan')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">{tr('Scan help')}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {tr('QR check-in and check-out')}
              </p>
            </div>
            <Icon name="chevron_right" size={20} className="text-[#102D24]" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/coordinator/settings')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">{tr('Settings')}</p>
              <p className="text-[13px] font-medium text-[#52665D]">{tr('Notifications')}</p>
            </div>
            <Icon name="chevron_right" size={20} className="text-[#102D24]" />
          </button>
        </div>

        <LanguageSwitcher variant="card" layoutId="lang-coord-profile" className="mt-6" />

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

export const AssignedShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { myLed, currentShift, events } = useApp();
  const shift = myLed.find((s) => s.id === params.get('shift')) ?? currentShift!;
  const ev = events.find((e) => e.id === shift.eventId)!;
  return (
    <PageTransition className="pb-28">
      <TopBar title={tr('Assigned shift')} onBack={() => navigate('/coordinator/profile')} />
      <main className="px-5 md:mx-auto md:max-w-[760px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
          <img
            src={ev.image}
            alt={ev.title}
            className="h-full w-full object-cover"
          />
        </div>
        <h1 className="font-display mt-4 text-[30px] leading-none text-[#102D24]">
          {ev.title.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[15px] font-semibold text-[#102D24]">
          {shiftLine(shift)}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {ev.meetingPoint}
        </p>
        <div className="mt-5 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B]">
            {tr('Your team')}
          </p>
          <p className="mt-1 text-[16px] font-bold text-[#102D24]">
            {tr('{0} [volunteer|volunteers] · Min {1}{2}', shift.registered, shift.min, shift.capped && (' '+tr('· Max {0}', shift.max)))}
          </p>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {shift.task || tr('No task description yet.')}
          </p>
        </div>
        <div className="mt-7">
          <Button variant="primary" onClick={() => navigate('/coordinator')}>
            {tr('Back to current shift')}
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordinatorSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { me, prefs, setPref, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Settings')} onBack={() => navigate('/coordinator/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('NOTIFICATIONS')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {tr('Coordinator · {0}', me.name)}
        </p>

        <LanguageSwitcher variant="card" layoutId="lang-coord-settings" className="mt-6" />

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <PushToggle />
          {prefs('coordinator').map(({ topic, label, on }) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{tr(label)}</span>
              <Toggle
                checked={on}
                onChange={(val) => setPref(topic, val)}
                label={tr(label)}
              />
            </div>
          ))}
        </div>


        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast(tr('Preferences saved'));
              navigate('/coordinator/profile');
            }}
          >
            {tr('Save preferences')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
