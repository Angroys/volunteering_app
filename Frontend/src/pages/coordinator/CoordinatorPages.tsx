import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CANDIDATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { getInitials, isPushSupported, requestPushPermission } from '../../utils/notifications';

export const CoordinatorHomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    volunteers,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();
  const { t, localizeNotification, translateShiftRole } = useI18n();
  const [inboxOpen, setInboxOpen] = useState(false);

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const waitingCount = volunteers.filter((v) => v.status === 'Expected').length;

  const coordNotifications = notifications
    .filter((n) => n.audience === 'coordinator')
    .map(localizeNotification);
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
            {t('coord.inboxBtn', { n: unreadCount })}
          </motion.button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        <div className="mb-3 flex items-baseline justify-between md:mb-6">
          <h1 className="font-display text-[32px] leading-none text-[#102D24] md:text-[40px]">
            {t('coord.currentShift')}
          </h1>
          <span className="text-[14px] font-bold text-[#52665D]">{translateShiftRole('Logistics')}</span>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
              <img
                src="/images/valea-morilor.png"
                alt={t('auth.heroEventTitle')}
                className="h-full w-full object-cover object-top"
              />
            </div>

            <h2 className="mt-4 text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[28px]">
              {t('auth.heroEventTitle')}
            </h2>
            <p className="mt-1 text-[15px] font-semibold text-[#102D24]">
              {t('chat.metaLogistics')} · 08:00 – 12:00
            </p>
            <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-[#52665D]">
              <Icon name="location_on" size={18} />
              <span>{t('auth.heroEventMeta')}</span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/coordinator/team')}
              className="mt-5 grid w-full grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-4 text-left cursor-pointer md:border-none md:py-0 md:gap-4"
            >
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {volunteers.length}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{t('coord.expected')}</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#00543B]">
                  {presentCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{t('coord.checkedIn')}</p>
              </div>
              <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
                <p className="font-display text-[29px] leading-none text-[#102D24]">
                  {waitingCount}
                </p>
                <p className="mt-1 text-[13px] font-medium text-[#52665D]">{t('coord.waiting')}</p>
              </div>
            </button>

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
                  {t('coord.nextTeam')}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {translateShiftRole('Logistics')}  ·  12:00 – 16:00
                </p>
              </div>
              <span className="text-[13px] font-bold text-[#00543B]">{t('coord.handoverLink')}</span>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </motion.button>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button size="md" variant="primary" onClick={() => navigate('/coordinator/team')}>
                {t('common.viewTeam')}
              </Button>
              <Button size="md" variant="outline" onClick={() => navigate('/coordinator/replacement')}>
                {t('common.findReplacement')}
              </Button>
            </div>
            <Button
              variant="primary"
              className="mt-3 md:bg-[#F3F8F0] md:text-[#52665D] md:border md:border-[#DDE8DF] md:hover:bg-[#E3F5CE]/50"
              onClick={() => navigate('/coordinator/scan')}
            >
              <Icon name="qr_code_scanner" size={19} className="hidden md:inline-flex" />
              <span>{t('coord.scanQrPass')}</span>
              <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2.5 py-0.5 text-[10px] font-bold text-[#52665D]">
                {t('common.mobileOnly')}
              </span>
            </Button>
          </div>

          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-8 rounded-[28px] border border-[#DDE8DF] bg-white p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-[24px] leading-none text-[#102D24]">
                {t('notif.inbox')}
              </h2>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead('coordinator')}
                    className="text-[11px] font-bold text-[#00543B] underline cursor-pointer"
                  >
                    {t('common.readAll')}
                  </button>
                )}
                <span className="rounded-full bg-[#00543B] px-3 py-1 text-[11px] font-bold text-white">
                  {t('coord.newCount', { n: unreadCount })}
                </span>
              </div>
            </div>
            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              {coordNotifications.length === 0 ? (
                <p className="py-6 text-center text-[13px] font-medium text-[#52665D]">
                  {t('notif.empty')}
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

      <BottomSheet open={inboxOpen} onClose={() => setInboxOpen(false)} title={t('notif.inbox')}>
        {unreadCount > 0 && (
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => markAllNotificationsRead('coordinator')}
              className="text-[12px] font-bold text-[#00543B] underline cursor-pointer"
            >
              {t('common.markAllRead')}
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
                <span className="text-[11px] font-bold text-[#00543B]">{t('common.new')}</span>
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
  const { t, translateStatus } = useI18n();
  const [query, setQuery] = useState('');

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const filtered = volunteers.filter(
    (v) =>
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.shortName.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.teamAttendance')} onBack={() => navigate('/coordinator')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">
            {t('coord.myTeam')}
          </h1>
          <span className="shrink-0 text-[14px] font-bold text-[#00543B]">
            {t('coord.hereCount', { present: presentCount, total: volunteers.length })}
          </span>
        </div>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {t('coord.teamSubtitle')}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('coord.searchByName')}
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
                ? t('attendance.inAt', { time: v.checkIn ?? '08:00' })
                : '08:00 – 12:00';
            return (
              <div key={v.id} className="flex items-center justify-between gap-2 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{sub}</p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <StatusBadge tone={tone}>{translateStatus(v.status)}</StatusBadge>
                  {v.status === 'Expected' && (
                    <button
                      type="button"
                      onClick={() => checkInVolunteer(v.id)}
                      className="rounded-full bg-[#00543B] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      {t('common.checkIn')}
                    </button>
                  )}
                  {v.status === 'Present' && (
                    <button
                      type="button"
                      onClick={() => checkOutVolunteer(v.id)}
                      className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                    >
                      {t('common.checkOut')}
                    </button>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => navigate(`/coordinator/chat/${v.id}`)}
                    aria-label={t('coord.msgAria', { name: v.shortName })}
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
            <span>{t('nav.scanQr')}</span>
            <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
              {t('common.mobile')}
            </span>
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/coordinator/replacement')}>
            {t('common.findReplacement')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordReplacementPage: React.FC = () => {
  const navigate = useNavigate();
  const { replacementStatus, setReplacementStatus, showToast } = useApp();
  const { t, localizeCandidate, translateShiftRole, translateStatus } = useI18n();

  if (replacementStatus === 'checked-in') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar
          title={t('replacement.checkInTitle')}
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
            {t('replacement.sofiaHere')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('replacement.oneSpotFilled')}
          </p>
          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setReplacementStatus('idle')}>
              {t('replacement.findBackup')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate('/coordinator/team')}>
              {t('common.viewTeam')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (replacementStatus === 'accepted') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('replacement.reqTitle')} onBack={() => setReplacementStatus('invited')} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="person_check" size={30} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('replacement.shiftAccepted')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('replacement.sofiaAccepted')}
          </p>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate('/coordinator/scan/replacement')}>
              {t('replacement.checkInSofia')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (replacementStatus === 'invited') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('replacement.reqTitle')} onBack={() => setReplacementStatus('idle')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('replacement.invitesSent')}
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {t('replacement.waitingFirst')}
          </p>

          <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
            {t('replacement.invitations')}
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {INITIAL_CANDIDATES.slice(0, 3).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{c.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">
                    {translateShiftRole('Logistics')}  ·  12:00
                  </p>
                </div>
                <StatusBadge tone="pending">{translateStatus('Pending')}</StatusBadge>
              </div>
            ))}
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setReplacementStatus('accepted');
                showToast(t('toast.sofiaAccepted'));
              }}
            >
              {t('replacement.refreshStatus')}
            </Button>
            <Button variant="outline" onClick={() => navigate('/coordinator/team')}>
              {t('replacement.backToTeam')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('common.findReplacement')} onBack={() => navigate('/coordinator')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {t('replacement.title')}
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {t('chat.metaLogistics')}  ·  08:00 – 12:00
        </p>

        <div className="mt-4 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[15px] font-bold text-[#102D24]">{t('replacement.openSpot')}</p>
          <p className="text-[13px] font-medium text-[#52665D]">
            {t('replacement.openSpotDesc')}
          </p>
        </div>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {t('replacement.availableNow')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {INITIAL_CANDIDATES.slice(0, 3).map((rawC) => {
            const c = localizeCandidate(rawC);
            return (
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
                    showToast(t('toast.invited', { name: c.shortName }));
                  }}
                >
                  {t('common.invite')}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            {t('replacement.firstAccepts')}
          </p>
          <Button
            variant="primary"
            onClick={() => {
              setReplacementStatus('invited');
              showToast(t('toast.invitesAll3'));
            }}
          >
            {t('replacement.inviteAll')}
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
  const { t, translateStatus } = useI18n();

  const [view, setView] = useState<'main' | 'extend' | 'extended' | 'incoming'>('main');

  const incomingPresent = handoverIncoming.filter((p) => p.status === 'Present').length;

  if (handoverComplete) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar
          title={t('handover.completeTitle')}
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
            {t('handover.teamReadyHeading')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('handover.teamReadyDesc')}
          </p>
          <div className="mt-auto pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverComplete(false);
                navigate('/coordinator/scan');
              }}
            >
              {t('handover.scanCheckOut')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'extend') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('handover.extendTitle')} onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('handover.askToStayHeading')}
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            {t('handover.extendMeta')}
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {['Ana M.', 'Victor C.', 'Elena R.'].map((name) => (
              <div key={name} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{name}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">
                    {t('handover.noOverlapping')}
                  </p>
                </div>
                <StatusBadge tone="confirmed">{translateStatus('Available')}</StatusBadge>
              </div>
            ))}
          </div>
          <div className="mt-auto pt-8">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverExtended(true);
                setView('extended');
                showToast(t('toast.extRequestsSent'));
              }}
            >
              {t('handover.sendRequests')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'extended') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('handover.extReqTitle')} onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('handover.reqSentHeading')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('handover.waitingConfirm')}
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('handover.newEndTime')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{t('handover.extra30')}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('handover.requestsLabel')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{t('handover.requestsVal')}</p>
            </div>
          </div>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => setView('main')}>
              {t('handover.backToHandover')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (view === 'incoming') {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('handover.incomingTitle')} onBack={() => setView('main')} />
        <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('handover.nextTeamHeading')}
          </h1>
          <p className="mt-1 text-[13px] font-medium text-[#52665D]">
            12:00 – 16:00
          </p>

          <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {handoverIncoming.map((p) => (
              <div key={p.name} className="flex items-center justify-between py-3">
                <span className="text-[15px] font-bold text-[#102D24]">{p.name}</span>
                <StatusBadge tone={p.status === 'Present' ? 'checked-in' : 'pending'}>
                  {translateStatus(p.status)}
                </StatusBadge>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-6">
            <Button
              variant="primary"
              onClick={() => {
                setHandoverComplete(true);
                showToast(t('toast.handoverConfirmed'));
              }}
            >
              {t('handover.confirmHandover')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('handover.pageTitle')} onBack={() => navigate('/coordinator')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('handover.title')}
          </h1>
          <span className="text-[16px] font-bold text-[#00543B]">11:45</span>
        </div>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {t('chat.metaLogistics')}
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <div className="rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
              {t('handover.currentTeam')}
            </p>
            <p className="mt-1 text-[18px] font-bold text-[#102D24]">{t('handover.onSite5')}</p>
          </div>
          <div className="rounded-[20px] border border-[#DDE8DF] bg-[#E3F5CE] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                {t('handover.nextTeam')}
              </p>
              <StatusBadge tone={incomingPresent >= 6 ? 'checked-in' : 'error'}>
                {incomingPresent >= 6 ? t('handover.ready') : t('handover.belowMin1')}
              </StatusBadge>
            </div>
            <p className="mt-1 text-[18px] font-bold text-[#102D24]">
              {t('handover.of7Here', { n: incomingPresent })}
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
              {t('handover.askToStayTitle')}
            </p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {t('handover.askToStayDesc')}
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
              <span>{t('handover.scanNextCrew')}</span>
              <span className="hidden md:inline-flex rounded-full bg-[#DDE8DF] px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
                {t('common.mobile')}
              </span>
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => {
                setHandoverInvited(true);
                showToast(t('toast.backupSent'));
              }}
            >
              {handoverInvited ? t('handover.backupSent') : t('replacement.findBackup')}
            </Button>
          </div>
          <Button variant="secondary" onClick={() => setView('incoming')}>
            {t('handover.viewIncoming')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const CoordinatorProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { profiles, exportMyData, deleteMyAccount } = useApp();
  const { t, localizeEvent, translateUserRole, translateStatus } = useI18n();
  const profile = profiles.coordinator;
  const [deleteOpen, setDeleteOpen] = useState(false);

  const ev1 = localizeEvent({
    id: 'valea-morilor',
    title: 'Valea Morilor cleanup',
    dateShort: 'Sat, 19 Dec',
    timeRange: '08:00 – 12:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: '',
    street: '',
    landmark: '',
    role: 'Logistics',
    taskDescription: '',
    image: '',
    registered: 0,
    min: 0,
    max: 0,
    published: true,
    mapPin: { x: 0, y: 0, icon: '', color: '' },
  });

  const ev2 = localizeEvent({
    id: 'food-drive',
    title: 'Community food drive',
    dateShort: 'Sun, 20 Dec',
    timeRange: '12:00 – 16:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: '',
    street: '',
    landmark: '',
    role: 'Distribution',
    taskDescription: '',
    image: '',
    registered: 0,
    min: 0,
    max: 0,
    published: true,
    mapPin: { x: 0, y: 0, icon: '', color: '' },
  });

  return (
    <PageTransition className="pb-32 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/coordinator/settings')}
            aria-label={t('common.settings')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="settings" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[860px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">
              {t('profile.title')}
            </h1>
            <Button
              size="sm"
              variant="lime"
              fullWidth={false}
              onClick={() => navigate('/coordinator/profile/edit')}
            >
              {t('common.editProfile')}
            </Button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[19px] font-bold text-white">
              {getInitials(profile.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[21px] font-bold text-[#102D24]">{profile.name}</p>
              <p className="truncate text-[14px] font-medium text-[#52665D]">
                {translateUserRole('coordinator')}  ·  {profile.organization || 'Relay Chișinău'}
              </p>
              <p className="truncate text-[12px] font-medium text-[#52665D]">{profile.email}</p>
            </div>
          </div>

          <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
            {t('coord.assignedShifts')}
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <button
              type="button"
              onClick={() => navigate('/coordinator')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{ev1.title}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {ev1.dateShort}  ·  {ev1.timeRange}
                </p>
              </div>
              <StatusBadge tone="checked-in">{translateStatus('Live')}</StatusBadge>
            </button>
            <button
              type="button"
              onClick={() => navigate('/coordinator/assigned-shift')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{ev2.title}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {ev2.dateShort}  ·  {ev2.timeRange}
                </p>
              </div>
              <StatusBadge tone="confirmed">{translateStatus('Next')}</StatusBadge>
            </button>
          </div>

          <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF]">
            <button
              type="button"
              onClick={() => navigate('/coordinator/profile/edit')}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{t('common.editProfile')}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {t('common.editProfileDesc')}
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
                <p className="text-[15px] font-bold text-[#102D24]">{t('common.settings')}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {t('common.deliveryChannels')}
                </p>
              </div>
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>
          </div>

          {/* Language Switcher Card */}
          <LanguageSwitcher variant="card" layoutId="lang-coord-profile" className="mt-6" />

          {/* Privacy & Data */}
          <div className="mt-4 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-5">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">
              {t('common.privacyTitle')}
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              {t('common.privacyDescCoord')}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button size="sm" variant="outline" onClick={() => exportMyData('coordinator')}>
                <Icon name="download" size={16} className="mr-1.5" />
                {t('common.exportMyData')}
              </Button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[13px] font-bold text-[#B42318] cursor-pointer"
              >
                <Icon name="delete_forever" size={17} />
                {t('common.deleteAccount')}
              </button>
            </div>
          </div>

          <div className="mt-7 md:hidden">
            <Button variant="outline" onClick={() => navigate('/login')}>
              {t('common.signOut')}
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('common.deleteAccTitle')}
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('common.deleteAccBodyCoord')}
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
            {t('common.confirmDeleteAcc')}
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteOpen(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const AssignedShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const { events } = useApp();
  const { t, localizeEvent } = useI18n();
  const rawEv = events.find((e) => e.id === 'food-drive') ?? events[0];
  const ev = localizeEvent(rawEv);

  return (
    <PageTransition className="pb-28">
      <TopBar title={t('coord.assignedShiftTitle')} onBack={() => navigate('/coordinator/profile')} />
      <main className="px-5 md:mx-auto md:max-w-[760px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="h-[132px] w-full overflow-hidden rounded-[22px] md:h-[220px]">
            <img
              src="/images/food-drive.png"
              alt={ev.title}
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-display mt-4 text-[30px] leading-none text-[#102D24]">
            {ev.title.toUpperCase()}
          </h1>
          <p className="mt-1.5 text-[15px] font-semibold text-[#102D24]">
            {ev.dateShort}  ·  {ev.timeRange}
          </p>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            {ev.meetingPoint}
          </p>
          <div className="mt-7">
            <Button variant="primary" onClick={() => navigate('/coordinator')}>
              {t('coord.backToCurrent')}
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
  const { t, translatePrefKey, translateUserRole } = useI18n();

  const ch = notificationChannels.coordinator;

  const handleTogglePush = async (enabled: boolean) => {
    if (!enabled) {
      updateNotificationChannels('coordinator', { push: false });
      return;
    }
    if (!isPushSupported()) {
      showToast(t('common.pushUnsupported'));
      return;
    }
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      updateNotificationChannels('coordinator', { push: true });
      showToast(t('common.pushEnabled'));
    } else {
      updateNotificationChannels('coordinator', { push: false });
      showToast(t('common.pushDenied'));
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('common.settings')} onBack={() => navigate('/coordinator/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('common.notifications').toUpperCase()}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {translateUserRole('coordinator')}  ·  {t('common.deliveryChannels')}
        </p>

        {/* Language Switcher Card */}
        <LanguageSwitcher variant="card" layoutId="lang-coord-settings" className="mt-6" />

        <h2 className="font-display mt-6 text-[17px] leading-none text-[#52665D]">
          {t('common.deliveryChannels')}
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">{t('common.inAppInbox')}</p>
              <p className="text-[12px] text-[#52665D]">{t('common.inAppInboxDesc')}</p>
            </div>
            <Toggle
              checked={ch.inApp}
              onChange={(val) => updateNotificationChannels('coordinator', { inApp: val })}
              label={t('common.inAppInbox')}
            />
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">{t('common.browserPush')}</p>
              <p className="text-[12px] text-[#52665D]">{t('common.browserPushCoordDesc')}</p>
            </div>
            <Toggle checked={ch.push} onChange={handleTogglePush} label={t('common.browserPush')} />
          </div>
          <div className="py-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold text-[#102D24]">{t('common.emailAlerts')}</p>
                <p className="text-[12px] text-[#52665D]">{t('common.emailAlertsDesc')}</p>
              </div>
              <Toggle
                checked={ch.email}
                onChange={(val) => updateNotificationChannels('coordinator', { email: val })}
                label={t('common.emailAlerts')}
              />
            </div>
            {ch.email && (
              <div className="mt-3">
                <Input
                  label={t('common.email')}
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
          {t('common.alertTypes')}
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {Object.entries(coordNotifPrefs).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">
                {translatePrefKey(label)}
              </span>
              <Toggle
                checked={enabled}
                onChange={(val) => setCoordNotifPref(label, val)}
                label={translatePrefKey(label)}
              />
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast(t('common.prefsSaved'));
              navigate('/coordinator/profile');
            }}
          >
            {t('common.savePrefs')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
