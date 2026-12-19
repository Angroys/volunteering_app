import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CANDIDATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';
import { getInitials, isPushSupported, requestPushPermission } from '../../utils/notifications';

export const CoordinatorHomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    volunteers,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();
  const [inboxOpen, setInboxOpen] = useState(false);

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const waitingCount = volunteers.filter((v) => v.status === 'Expected').length;

  const coordNotifications = notifications.filter((n) => n.audience === 'coordinator');
  const unreadCount = coordNotifications.filter((n) => !n.read).length;

  const openNotification = (id: string, to: string) => {
    markNotificationRead(id);
    setInboxOpen(false);
    navigate(to);
  };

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
            Inbox  ·  {unreadCount}
          </motion.button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        <div className="mb-3 flex items-baseline justify-between md:mb-6">
          <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[40px]">
            CURRENT SHIFT
          </h1>
          <span className="text-[14px] font-bold text-[#52665D]">Logistics</span>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Left Operations Column */}
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
              <img
                src="/images/valea-morilor.png"
                alt="Valea Morilor cleanup"
                className="h-full w-full object-cover object-top"
              />
            </div>

            <h2 className="mt-4 text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[28px]">
              Valea Morilor cleanup
            </h2>
            <p className="mt-1 text-[15px] font-semibold text-[#102D24]">
              Sat, 19 Dec  ·  08:00 – 12:00
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-[#52665D]">
              <Icon name="location_on" size={18} />
              <span>Main stairs · Str. Alexei Mateevici</span>
            </div>

            {/* Live Counters */}
            <button
              type="button"
              onClick={() => navigate('/coordinator/team')}
              className="mt-5 grid w-full grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-4 text-left cursor-pointer md:border-none md:py-0 md:gap-4"
            >
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {volunteers.length}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">Expected</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#00543B]">
                  {presentCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">Checked in</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {waitingCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">Waiting</p>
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
                  Next team
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Logistics  ·  12:00 – 16:00
                </p>
              </div>
              <span className="text-[13px] font-bold text-[#00543B]">Handover</span>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </motion.button>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button size="md" variant="primary" onClick={() => navigate('/coordinator/team')}>
                View team
              </Button>
              <Button size="md" variant="outline" onClick={() => navigate('/coordinator/replacement')}>
                Find replacement
              </Button>
            </div>
            <Button
              variant="primary"
              className="mt-3 md:bg-[#F3F8F0] md:text-[#52665D] md:border md:border-[#DDE8DF] md:hover:bg-[#E3F5CE]/50"
              onClick={() => navigate('/coordinator/scan')}
            >
              <Icon name="qr_code_scanner" size={19} className="hidden md:inline-flex" />
              <span>Scan QR pass</span>
              <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2.5 py-0.5 text-[10px] font-bold text-[#52665D]">
                Mobile only
              </span>
            </Button>
          </div>

          {/* Desktop Persistent Inline Inbox Card */}
          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-8 rounded-[28px] border border-[#DDE8DF] bg-white p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-[24px] leading-none text-[#102D24]">
                INBOX
              </h2>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead('coordinator')}
                    className="text-[11px] font-bold text-[#00543B] underline cursor-pointer"
                  >
                    Read all
                  </button>
                )}
                <span className="rounded-full bg-[#00543B] px-3 py-1 text-[11px] font-bold text-white">
                  {unreadCount} new
                </span>
              </div>
            </div>
            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              {coordNotifications.length === 0 ? (
                <p className="py-6 text-center text-[13px] font-medium text-[#52665D]">
                  No notifications yet.
                </p>
              ) : (
                coordNotifications.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openNotification(item.id, item.to)}
                    className="flex w-full items-center gap-3 py-3.5 text-left hover:bg-[#F3F8F0]/70 rounded-[16px] px-2 -mx-2 transition-colors cursor-pointer"
                  >
                    <div
                      className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full ${
                        !item.read
                          ? 'bg-[#E3F5CE] text-[#00543B]'
                          : 'bg-[#F3F8F0] text-[#52665D]'
                      }`}
                    >
                      <Icon name={item.icon || 'notifications'} size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold text-[#102D24]">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] font-medium text-[#52665D]">
                        {item.body}
                      </p>
                      <p className="text-[11px] font-medium text-[#52665D]/80">{item.time}</p>
                    </div>
                    {!item.read && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#00543B]" />
                    )}
                    <Icon name="chevron_right" size={20} className="shrink-0 text-[#102D24]" />
                  </button>
                ))
              )}
            </div>
          </aside>
        </div>
      </main>

      <BottomSheet open={inboxOpen} onClose={() => setInboxOpen(false)} title="INBOX">
        {unreadCount > 0 && (
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => markAllNotificationsRead('coordinator')}
              className="text-[12px] font-bold text-[#00543B] underline cursor-pointer"
            >
              Mark all as read
            </button>
          </div>
        )}
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {coordNotifications.slice(0, 8).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openNotification(item.id, item.to)}
              className="flex w-full items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div
                className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${
                  !item.read
                    ? 'bg-[#E3F5CE] text-[#00543B]'
                    : 'bg-[#F3F8F0] text-[#52665D]'
                }`}
              >
                <Icon name={item.icon || 'notifications'} size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[#102D24]">
                  {item.title}
                </p>
                <p className="truncate text-[12px] font-medium text-[#52665D]">
                  {item.body} · {item.time}
                </p>
              </div>
              {!item.read && (
                <span className="text-[11px] font-bold text-[#00543B]">New</span>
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
  const { volunteers, checkInVolunteer, checkOutVolunteer } = useApp();
  const [query, setQuery] = useState('');

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const filtered = volunteers.filter(
    (v) =>
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.shortName.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Team attendance" onBack={() => navigate('/coordinator')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">MY TEAM</h1>
          <span className="text-[14px] font-bold text-[#00543B]">
            {presentCount} of {volunteers.length} here
          </span>
        </div>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Logistics  ·  Manual check-in/out works on desktop & mobile
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name"
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {filtered.map((v) => {
            const tone =
              v.status === 'Present'
                ? 'checked-in'
                : v.status === 'Checked out'
                ? 'checked-out'
                : 'pending';
            const sub =
              v.status === 'Checked out'
                ? `${v.checkIn ?? '08:00'} – ${v.checkOut ?? '11:47'}  ·  ${v.hoursWorked}`
                : v.status === 'Present'
                ? `In ${v.checkIn ?? '08:00'}`
                : '08:00 – 12:00';
            return (
              <div key={v.id} className="flex items-center justify-between gap-2 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{sub}</p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <StatusBadge tone={tone}>{v.status}</StatusBadge>
                  {v.status === 'Expected' && (
                    <button
                      type="button"
                      onClick={() => checkInVolunteer(v.id)}
                      className="rounded-full bg-[#00543B] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Check in
                    </button>
                  )}
                  {v.status === 'Present' && (
                    <button
                      type="button"
                      onClick={() => checkOutVolunteer(v.id)}
                      className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                    >
                      Check out
                    </button>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => navigate(`/coordinator/chat/${v.id}`)}
                    aria-label={`Message ${v.shortName}`}
                    className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#00543B] cursor-pointer"
                  >
                    <Icon name="chat_bubble_outline" size={17} />
                  </motion.button>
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
            onClick={() => navigate('/coordinator/scan')}
          >
            <span>Scan QR</span>
            <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
              Mobile
            </span>
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/coordinator/replacement')}>
            Find replacement
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordReplacementPage: React.FC = () => {
  const navigate = useNavigate();
  const { replacementStatus, setReplacementStatus, showToast } = useApp();

  if (replacementStatus === 'checked-in') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar
          title="Replacement check-in"
          onBack={() => {
            setReplacementStatus('idle');
            navigate('/coordinator');
          }}
        />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="check_circle" size={32} filled />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            SOFIA IS HERE
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            One replacement spot filled.
          </p>
          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setReplacementStatus('idle')}>
              Find backup
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate('/coordinator/team')}>
              View team
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (replacementStatus === 'accepted') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Replacement request" onBack={() => setReplacementStatus('invited')} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="person_check" size={30} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            SHIFT ACCEPTED
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            Sofia R. accepted the invitation.
          </p>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate('/coordinator/scan/replacement')}>
              Check in Sofia
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (replacementStatus === 'invited') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Replacement request" onBack={() => setReplacementStatus('idle')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            INVITES SENT
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            Waiting for the first available volunteer.
          </p>

          <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
            INVITATIONS
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {INITIAL_CANDIDATES.slice(0, 3).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{c.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">
                    Logistics  ·  Until 12:00
                  </p>
                </div>
                <StatusBadge tone="pending">Pending</StatusBadge>
              </div>
            ))}
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setReplacementStatus('accepted');
                showToast('Sofia R. accepted the shift!');
              }}
            >
              Refresh status
            </Button>
            <Button variant="outline" onClick={() => navigate('/coordinator/team')}>
              Back to team
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Find replacement" onBack={() => navigate('/coordinator')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          FIND REPLACEMENT
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Logistics  ·  Sat, 19 Dec  ·  08:00 – 12:00
        </p>

        <div className="mt-4 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[15px] font-bold text-[#102D24]">1 open spot</p>
          <p className="text-[13px] font-medium text-[#52665D]">
            Cover the rest of the shift until 12:00.
          </p>
        </div>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          AVAILABLE NOW
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {INITIAL_CANDIDATES.slice(0, 3).map((c) => (
            <div key={c.id} className="flex items-center justify-between py-4">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.shortName}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{c.freeUntil}</p>
              </div>
              <Button
                size="sm"
                variant="lime"
                fullWidth={false}
                onClick={() => {
                  setReplacementStatus('invited');
                  showToast(`Invited ${c.shortName}`);
                }}
              >
                Invite
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            The first person to accept gets the spot.
          </p>
          <Button
            variant="primary"
            onClick={() => {
              setReplacementStatus('invited');
              showToast('Invites sent to all 3 volunteers');
            }}
          >
            Invite all 3
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftHandoverPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    handoverIncoming,
    setHandoverExtended,
    handoverComplete,
    setHandoverComplete,
    handoverInvited,
    setHandoverInvited,
    showToast,
  } = useApp();

  const [view, setView] = useState<'main' | 'extend' | 'extended' | 'incoming'>('main');

  const incomingPresent = handoverIncoming.filter((p) => p.status === 'Present').length;

  if (handoverComplete) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar
          title="Handover complete"
          onBack={() => {
            setHandoverComplete(false);
            navigate('/coordinator');
          }}
        />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="check_circle" size={32} filled />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            TEAM READY
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            The next team took over at 12:00.
          </p>
          <div className="mt-auto pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverComplete(false);
                navigate('/coordinator/scan');
              }}
            >
              Scan check-out passes
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'extend') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Extend shift" onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            ASK TO STAY
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            Logistics  ·  Shift ends at 12:00  →  New end time: 12:30
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {['Ana M.', 'Victor C.', 'Elena R.'].map((name) => (
              <div key={name} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{name}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">
                    No overlapping shifts
                  </p>
                </div>
                <StatusBadge tone="confirmed">Available</StatusBadge>
              </div>
            ))}
          </div>
          <div className="mt-auto pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverExtended(true);
                setView('extended');
                showToast('Extension requests sent');
              }}
            >
              Send requests
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'extended') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Extension requests" onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            REQUESTS SENT
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            Waiting for confirmation from the team.
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">New end time</p>
              <p className="text-[15px] font-bold text-[#102D24]">12:30  ·  30 extra minutes</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">Requests</p>
              <p className="text-[15px] font-bold text-[#102D24]">3 pending  ·  0 accepted</p>
            </div>
          </div>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => setView('main')}>
              Back to handover
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'incoming') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Incoming team" onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            NEXT TEAM
          </h1>
          <p className="mt-1 text-[13px] font-medium text-[#52665D]">
            Logistics  ·  12:00 – 16:00
          </p>

          <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {handoverIncoming.map((p) => (
              <div key={p.name} className="flex items-center justify-between py-3">
                <span className="text-[15px] font-bold text-[#102D24]">{p.name}</span>
                <StatusBadge tone={p.status === 'Present' ? 'checked-in' : 'pending'}>
                  {p.status}
                </StatusBadge>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-6">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverComplete(true);
                showToast('Handover confirmed!');
              }}
            >
              Confirm handover
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Shift handover" onBack={() => navigate('/coordinator')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            HANDOVER
          </h1>
          <span className="text-[16px] font-bold text-[#00543B]">11:45</span>
        </div>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Logistics  ·  Sat, 19 Dec
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <div className="rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
              Current team · 08:00 – 12:00
            </p>
            <p className="mt-1 text-[18px] font-bold text-[#102D24]">5 on site</p>
          </div>
          <div className="rounded-[20px] border border-[#DDE8DF] bg-[#E3F5CE] p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                Next team · 12:00 – 16:00
              </p>
              <StatusBadge tone={incomingPresent >= 6 ? 'checked-in' : 'error'}>
                {incomingPresent >= 6 ? 'Ready' : '1 below min'}
              </StatusBadge>
            </div>
            <p className="mt-1 text-[18px] font-bold text-[#102D24]">
              {incomingPresent} of 7 here
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setView('extend')}
          className="mt-5 flex items-center justify-between rounded-[20px] border border-[#102D24] px-4 py-4 text-left cursor-pointer"
        >
          <div>
            <p className="text-[15px] font-bold text-[#102D24]">
              Ask the current team to stay
            </p>
            <p className="text-[12px] font-medium text-[#52665D]">
              Extra time requires their consent.
            </p>
          </div>
          <Icon name="chevron_right" size={20} className="text-[#102D24]" />
        </button>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              size="md"
              variant="primary"
              className="md:bg-[#F3F8F0] md:text-[#52665D] md:border md:border-[#DDE8DF]"
              onClick={() => navigate('/coordinator/scan/incoming')}
            >
              <span>Scan next crew</span>
              <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
                Mobile
              </span>
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => {
                setHandoverInvited(true);
                showToast('Backup invites sent');
              }}
            >
              {handoverInvited ? 'Backup sent ✓' : 'Find backup'}
            </Button>
          </div>
          <Button variant="secondary" onClick={() => setView('incoming')}>
            View incoming team
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordinatorProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { profiles, exportMyData, deleteMyAccount } = useApp();
  const profile = profiles.coordinator;
  const [deleteOpen, setDeleteOpen] = useState(false);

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
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">PROFILE</h1>
            <Button
              size="sm"
              variant="lime"
              fullWidth={false}
              onClick={() => navigate('/coordinator/profile/edit')}
            >
              Edit profile
            </Button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#102D24] text-[19px] font-bold text-white">
              {getInitials(profile.name)}
            </div>
            <div>
              <p className="text-[21px] font-bold text-[#102D24]">{profile.name}</p>
              <p className="text-[14px] font-medium text-[#52665D]">
                Coordinator  ·  {profile.organization ?? 'Relay Chișinău'}
              </p>
              <p className="text-[12px] font-medium text-[#52665D]">{profile.email}</p>
            </div>
          </div>

          <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
            ASSIGNED SHIFTS
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <button
              type="button"
              onClick={() => navigate('/coordinator')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">Valea Morilor cleanup</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Sat, 19 Dec  ·  08:00 – 12:00
                </p>
              </div>
              <StatusBadge tone="checked-in">Live</StatusBadge>
            </button>
            <button
              type="button"
              onClick={() => navigate('/coordinator/assigned-shift')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">Community food drive</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Sun, 20 Dec  ·  12:00 – 16:00
                </p>
              </div>
              <StatusBadge tone="confirmed">Next</StatusBadge>
            </button>
          </div>

          <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF]">
            <button
              type="button"
              onClick={() => navigate('/coordinator/profile/edit')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">Edit profile</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Name, email, phone and organization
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
                <p className="text-[15px] font-bold text-[#102D24]">Settings</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  In-app, push & email notifications
                </p>
              </div>
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>
          </div>

          {/* Privacy & Data */}
          <div className="mt-6 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-5">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">
              PRIVACY & DATA
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              Export a JSON copy of your profile & shifts, or permanently delete your account.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button size="sm" variant="outline" onClick={() => exportMyData('coordinator')}>
                <Icon name="download" size={16} className="mr-1.5" />
                Export my data
              </Button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[13px] font-bold text-[#B42318] cursor-pointer"
              >
                <Icon name="delete_forever" size={17} />
                Delete account
              </button>
            </div>
          </div>

          <div className="mt-7 md:hidden">
            <Button variant="outline" onClick={() => navigate('/login')}>
              Sign out
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="DELETE ACCOUNT?"
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          This removes your coordinator profile and preferences from Relay. You will be signed out immediately.
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              deleteMyAccount('coordinator');
              setDeleteOpen(false);
              navigate('/login');
            }}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            Confirm & delete account
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const AssignedShiftPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <PageTransition className="pb-28">
      <TopBar title="Assigned shift" onBack={() => navigate('/coordinator/profile')} />
      <main className="px-5 md:mx-auto md:max-w-[760px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
            <img
              src="/images/food-drive.png"
              alt="Community food drive"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-display mt-4 text-[30px] leading-none text-[#102D24]">
            COMMUNITY FOOD DRIVE
          </h1>
          <p className="mt-1.5 text-[15px] font-semibold text-[#102D24]">
            Sun, 20 Dec  ·  12:00 – 16:00
          </p>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            Central entrance · Bd. Ștefan cel Mare
          </p>
          <div className="mt-7">
            <Button variant="primary" onClick={() => navigate('/coordinator')}>
              Back to current shift
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordinatorSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    coordNotifPrefs,
    setCoordNotifPref,
    notificationChannels,
    updateNotificationChannels,
    showToast,
  } = useApp();

  const ch = notificationChannels.coordinator;

  const handleTogglePush = async (enabled: boolean) => {
    if (!enabled) {
      updateNotificationChannels('coordinator', { push: false });
      return;
    }
    if (!isPushSupported()) {
      showToast('Browser push is not supported here');
      return;
    }
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      updateNotificationChannels('coordinator', { push: true });
      showToast('Browser push notifications enabled');
    } else {
      updateNotificationChannels('coordinator', { push: false });
      showToast('Push permission declined');
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Settings" onBack={() => navigate('/coordinator/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          NOTIFICATIONS
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Coordinator  ·  Delivery channels & shift alerts
        </p>

        <h2 className="font-display mt-6 text-[17px] leading-none text-[#52665D]">
          DELIVERY CHANNELS
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">In-app inbox</p>
              <p className="text-[12px] text-[#52665D]">Instant alerts inside Relay</p>
            </div>
            <Toggle
              checked={ch.inApp}
              onChange={(val) => updateNotificationChannels('coordinator', { inApp: val })}
              label="In-app inbox"
            />
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">Browser push</p>
              <p className="text-[12px] text-[#52665D]">OS push notifications via browser API</p>
            </div>
            <Toggle checked={ch.push} onChange={handleTogglePush} label="Browser push" />
          </div>
          <div className="py-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold text-[#102D24]">Email alerts</p>
                <p className="text-[12px] text-[#52665D]">Handover & replacement emails</p>
              </div>
              <Toggle
                checked={ch.email}
                onChange={(val) => updateNotificationChannels('coordinator', { email: val })}
                label="Email alerts"
              />
            </div>
            {ch.email && (
              <div className="mt-3">
                <Input
                  label="Email address"
                  type="email"
                  value={ch.emailAddress}
                  onChange={(e) =>
                    updateNotificationChannels('coordinator', { emailAddress: e.target.value })
                  }
                />
              </div>
            )}
          </div>
        </div>

        <h2 className="font-display mt-6 text-[17px] leading-none text-[#52665D]">
          ALERT TYPES
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {Object.entries(coordNotifPrefs).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{label}</span>
              <Toggle
                checked={enabled}
                onChange={(val) => setCoordNotifPref(label, val)}
                label={label}
              />
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast('Preferences saved');
              navigate('/coordinator/profile');
            }}
          >
            Save preferences
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
