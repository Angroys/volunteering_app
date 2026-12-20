import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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

export const AttendanceHoursPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers, activeEventId, checkInVolunteer, checkOutVolunteer, showToast } = useApp();
  const { t, translateStatus } = useI18n();

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const checkedOutCount = volunteers.filter((v) => v.status === 'Checked out').length;
  const noScansCount = volunteers.filter((v) => v.status === 'Expected').length;

  const handleExportCsv = () => {
    const header = 'Name,Status,Check-in,Check-out,Hours\n';
    const rows = volunteers
      .map((v) => `${v.shortName},${v.status},${v.checkIn ?? '-'},${v.checkOut ?? '-'},${v.hoursWorked}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance-19-dec.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('toast.csvDownloaded'));
    navigate('/organizer/confirm/export');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.attendanceHours')} onBack={() => navigate(`/organizer/event/${activeEventId}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('attendance.title')}
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {t('attendance.subtitle')}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[28px] leading-none text-[#00543B]">{presentCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('attendance.present')}</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{checkedOutCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('attendance.checkedOut')}</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{noScansCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('attendance.expected')}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {volunteers.map((v) => {
            const tone =
              v.status === 'Present'
                ? 'checked-in'
                : v.status === 'Checked out'
                ? 'checked-out'
                : 'pending';
            const timeLabel =
              v.status === 'Checked out'
                ? `${v.checkIn ?? '08:00'} – ${v.checkOut ?? '11:47'} · ${v.hoursWorked}`
                : v.status === 'Present'
                ? t('attendance.inAt', { time: v.checkIn ?? '08:00' })
                : t('attendance.notCheckedIn');
            return (
              <div key={v.id} className="flex items-center justify-between gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{timeLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={tone}>{translateStatus(v.status)}</StatusBadge>
                  {v.status === 'Expected' && (
                    <button
                      type="button"
                      onClick={() => checkInVolunteer(v.id)}
                      className="rounded-full bg-[#00543B] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      {t('common.checkIn')}
                    </button>
                  )}
                  {v.status === 'Present' && (
                    <button
                      type="button"
                      onClick={() => checkOutVolunteer(v.id)}
                      className="rounded-full bg-[#E3F5CE] px-3 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                    >
                      {t('common.checkOut')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-6">
          <Button size="md" variant="primary" onClick={handleExportCsv}>
            {t('attendance.exportCsv')}
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/organizer/shift/s1/team')}>
            {t('attendance.manageTeam')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

const ScheduleBlocks: React.FC<{ eventId?: string }> = ({ eventId }) => {
  const { shifts } = useApp();
  const { t, localizeShift } = useI18n();
  const list = (eventId ? shifts.filter((s) => s.eventId === eventId) : shifts).map(localizeShift);
  return (
    <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
      {list.map((s) => {
        const need = s.min - s.registered;
        return (
          <div key={s.id} className="py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[16px] font-bold text-[#102D24]">{s.role}</p>
              <span className="text-[12px] font-bold text-[#00543B]">
                {s.registered} / {s.max} ·{' '}
                {s.registered >= s.max
                  ? t('common.full')
                  : need > 0
                  ? t('common.needCount', { n: need })
                  : t('common.covered')}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] font-semibold text-[#52665D]">
              {s.date} · {s.startTime} – {s.endTime}
            </p>
            <p className="mt-1.5 text-[13px] font-medium text-[#102D24] leading-relaxed">
              {s.volunteersList.length > 0 ? s.volunteersList.join(' · ') : t('schedule.noVolsYet')}
            </p>
          </div>
        );
      })}
    </div>
  );
};

export const PublicSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { events, activeEventId, setSchedulePublished, showToast } = useApp();
  const { t, localizeEvent } = useI18n();
  const rawEv = events.find((e) => e.id === activeEventId) ?? events[0];
  const ev = rawEv ? localizeEvent(rawEv) : undefined;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.publicSchedule')} onBack={() => navigate(`/organizer/event/${ev?.id ?? 'valea-morilor'}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {t('schedule.shiftSchedule')}
        </h1>
        <p className="mt-1.5 text-[16px] font-bold text-[#102D24]">{ev?.title}</p>
        <p className="text-[13px] font-medium text-[#52665D]">{ev?.dateShort}  ·  {ev?.city}</p>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[13px] font-semibold text-[#102D24]">{t('schedule.publicVis')}</span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {ev?.published ? t('schedule.eventPublished') : t('schedule.draftFirst')}
          </span>
        </div>

        <ScheduleBlocks eventId={ev?.id} />

        <div className="mt-auto pt-7">
          <Button
            variant="primary"
            onClick={() => {
              setSchedulePublished(true);
              showToast(t('toast.scheduleLive'));
              navigate('/organizer/schedule/published');
            }}
          >
            {t('org.publishSchedule')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const PublishedSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEventId, showToast } = useApp();
  const { t } = useI18n();

  const handleCopy = () => {
    navigator.clipboard?.writeText('https://relay.example/s/valea-morilor').catch(() => {});
    showToast(t('toast.linkCopied'));
    navigate('/organizer/confirm/link');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.publicSchedule')} onBack={() => navigate(`/organizer/event/${activeEventId}`)} />
      <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[660px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
        <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
          <Icon name="public" size={28} />
        </div>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('schedule.liveTitle')}
        </h1>
        <p className="mt-2 text-[15px] font-medium text-[#52665D]">
          {t('schedule.liveDesc')}
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.event')}</p>
            <p className="text-[15px] font-bold text-[#102D24]">{t('auth.heroEventTitle')}</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('schedule.publicLink')}</p>
            <p className="text-[15px] font-bold text-[#00543B]">relay.example/s/valea-morilor</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('schedule.publicView')}</p>
            <p className="text-[14px] font-medium text-[#102D24]">
              {t('schedule.publicViewDesc')}
            </p>
          </div>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
          <Button size="md" variant="primary" onClick={handleCopy}>
            {t('schedule.copyLink')}
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/s/valea-morilor')}>
            {t('common.preview')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const PublicGuestSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { events, schedulePublished } = useApp();
  const { t, localizeEvent } = useI18n();
  const rawEv = events.find((e) => e.id === 'valea-morilor');
  const ev = rawEv ? localizeEvent(rawEv) : undefined;

  const isPublic = Boolean(rawEv && rawEv.published && schedulePublished);

  return (
    <PageTransition className="flex flex-col pb-10">
      <BrandHeader
        keepOnDesktop
        right={<LanguageSwitcher variant="compact" layoutId="lang-public" />}
        onLogoClick={() => navigate('/login')}
      />
      <main className="px-5 md:mx-auto md:w-full md:max-w-[880px] md:px-8 md:pb-12">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          {!isPublic ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-4 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#F3F8F0] text-[#52665D]">
                <Icon name="visibility_off" size={28} />
              </div>
              <h1 className="font-display text-[32px] leading-none text-[#102D24]">
                {t('schedule.unavailableTitle')}
              </h1>
              <p className="mt-2 text-[14px] font-medium text-[#52665D]">
                {t('schedule.unavailableDesc')}
              </p>
              <div className="mt-6 inline-block">
                <Button variant="outline" size="md" fullWidth={false} onClick={() => navigate('/login')}>
                  {t('schedule.openRelayApp')}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="font-display text-[36px] leading-none text-[#102D24]">
                {t('schedule.shiftSchedule')}
              </h1>
              <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">{ev?.title}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {ev?.dateShort}  ·  {ev?.city}
              </p>

              <ScheduleBlocks eventId={ev?.id} />

              <div className="mt-8">
                <Button variant="outline" onClick={() => navigate('/login')}>
                  {t('schedule.openRelayApp')}
                </Button>
              </div>
            </>
          )}
        </div>
      </main>
    </PageTransition>
  );
};

export const OrganizerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { orgAccessRequests, profiles, exportMyData, deleteMyAccount } = useApp();
  const { t } = useI18n();
  const pendingCount = orgAccessRequests.filter((r) => r.status === 'Pending').length;
  const profile = profiles.organizer;
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/organizer/settings')}
            aria-label={t('common.settings')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="settings" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[880px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">
              {t('profile.title')}
            </h1>
            <Button
              size="sm"
              variant="lime"
              fullWidth={false}
              onClick={() => navigate('/organizer/profile/edit')}
            >
              {t('common.editProfile')}
            </Button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#00543B] text-[19px] font-bold text-white">
              {getInitials(profile.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
                {profile.name}
              </p>
              <p className="truncate text-[14px] font-medium text-[#52665D]">
                {t('nav.leadOrganizer')}  ·  {profile.organization || 'Relay Chișinău'}
              </p>
              <p className="truncate text-[12px] font-medium text-[#52665D]">{profile.email}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {[
              {
                icon: 'edit',
                title: t('common.editProfile'),
                desc: t('common.editProfileDesc'),
                to: '/organizer/profile/edit',
              },
              {
                icon: 'how_to_reg',
                title: t('nav.accessRequests'),
                desc: t('access.desc'),
                badge: pendingCount > 0 ? String(pendingCount) : undefined,
                to: '/organizer/access-requests',
              },
              {
                icon: 'badge',
                title: t('nav.coordinators'),
                desc: t('org.coordinatorsDesc'),
                to: '/organizer/coordinators',
              },
              {
                icon: 'fact_check',
                title: t('nav.attendanceHours'),
                desc: t('confirm.exportDesc'),
                to: '/organizer/attendance',
              },
              {
                icon: 'public',
                title: t('nav.publicSchedule'),
                desc: t('schedule.liveDesc'),
                to: '/organizer/schedule/published',
              },
              {
                icon: 'settings',
                title: t('common.settings'),
                desc: t('common.deliveryChannels'),
                to: '/organizer/settings',
              },
            ].map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
              >
                <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={item.icon} size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#102D24]">{item.title}</p>
                  <p className="truncate text-[13px] font-medium text-[#52665D]">{item.desc}</p>
                </div>
                {item.badge && (
                  <span className="flex h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded-full bg-[#00543B] px-2 text-[12px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
                <Icon name="chevron_right" size={20} className="shrink-0 text-[#102D24]" />
              </button>
            ))}
          </div>

          {/* Language Switcher Card */}
          <LanguageSwitcher variant="card" layoutId="lang-org-profile" className="mt-6" />

          {/* Privacy & Data (GDPR) */}
          <div className="mt-4 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-5">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">
              {t('common.privacyTitle')}
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              {t('common.privacyDescOrg')}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button size="sm" variant="outline" onClick={() => exportMyData('organizer')}>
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
          {t('common.deleteAccBodyOrg')}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              deleteMyAccount('organizer');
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

export const AccessRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { orgAccessRequests, updateOrgAccessRequest, showToast } = useApp();
  const { t, translateShiftRole, translateStatus } = useI18n();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.accessRequests')} onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('access.title')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Relay Chișinău  ·  {t('nav.leadOrganizer')}
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {orgAccessRequests.map((req) => (
            <div
              key={req.id}
              className={`rounded-[20px] border p-4 ${
                req.status === 'Pending'
                  ? 'border-[#DDE8DF] bg-[#F3F8F0]'
                  : 'border-[#DDE8DF] bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{req.name}</p>
                  <p className="text-[13px] font-semibold text-[#00543B]">
                    {translateShiftRole(req.role)}
                  </p>
                  <p className="text-[13px] font-medium text-[#52665D]">{req.email}</p>
                </div>
                <StatusBadge
                  tone={
                    req.status === 'Approved'
                      ? 'checked-in'
                      : req.status === 'Declined'
                      ? 'error'
                      : 'pending'
                  }
                >
                  {translateStatus(req.status)}
                </StatusBadge>
              </div>
              {req.status === 'Pending' && (
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      updateOrgAccessRequest(req.id, 'Approved');
                      showToast(t('toast.accessApproved', { name: req.name }));
                      navigate('/organizer/confirm/approved');
                    }}
                  >
                    {t('access.approve')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      updateOrgAccessRequest(req.id, 'Declined');
                      showToast(t('toast.accessDeclined', { name: req.name }));
                      navigate('/organizer/confirm/declined');
                    }}
                  >
                    {t('common.decline')}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate('/organizer/profile')}>
            {t('access.backToProfile')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftTeamPage: React.FC = () => {
  const { id = 's1' } = useParams();
  const navigate = useNavigate();
  const { shifts, volunteers, checkInVolunteer, checkOutVolunteer } = useApp();
  const { t, localizeShift, translateStatus } = useI18n();
  const rawShift = shifts.find((s) => s.id === id) ?? shifts[0];
  const shift = rawShift ? localizeShift(rawShift) : undefined;
  const [query, setQuery] = React.useState('');

  if (!shift) return null;

  const members = shift.volunteersList
    .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
    .map((name) => {
      const match = volunteers.find(
        (v) =>
          v.name.toLowerCase() === name.toLowerCase() ||
          v.shortName.toLowerCase() === name.toLowerCase() ||
          v.name.toLowerCase().startsWith(name.toLowerCase().split(' ')[0])
      );
      return {
        display: match?.shortName ?? name,
        record: match ?? null,
      };
    });

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('team.shiftTeamTitle')} onBack={() => navigate(`/organizer/shift/${shift.id}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {shift.role.toUpperCase()}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('team.findVolPh')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {members.length === 0 ? (
            <p className="py-6 text-center text-[13px] font-medium text-[#52665D]">
              {t('team.noMatchingVols')}
            </p>
          ) : (
            members.map(({ display, record }, idx) => {
              const status = record?.status ?? 'Expected';
              const tone =
                status === 'Present'
                  ? 'checked-in'
                  : status === 'Checked out'
                  ? 'checked-out'
                  : 'pending';
              return (
                <div key={`${display}-${idx}`} className="flex items-center justify-between gap-2 py-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (record) navigate(`/organizer/volunteer/${record.id}`);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="truncate text-[15px] font-bold text-[#102D24]">{display}</p>
                    <p className="text-[12px] font-medium text-[#52665D]">
                      {record?.checkIn
                        ? t('attendance.inAt', { time: record.checkIn })
                        : `${shift.startTime} – ${shift.endTime}`}
                    </p>
                  </button>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={tone}>{translateStatus(status)}</StatusBadge>
                    {record && status === 'Expected' && (
                      <button
                        type="button"
                        onClick={() => checkInVolunteer(record.id)}
                        className="rounded-full bg-[#00543B] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {t('common.inShort')}
                      </button>
                    )}
                    {record && status === 'Present' && (
                      <button
                        type="button"
                        onClick={() => checkOutVolunteer(record.id)}
                        className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                      >
                        {t('common.outShort')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          <div className="grid grid-cols-2 gap-2.5">
            <Button size="md" variant="primary" onClick={() => navigate(`/organizer/shift/${shift.id}/assign`)}>
              {t('shifts.addVolunteer')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}>
              {t('common.findReplacement')}
            </Button>
          </div>
          <Button size="md" variant="secondary" onClick={() => navigate('/organizer/scan')}>
            <span>{t('nav.scanQr')}</span>
            <span className="hidden md:inline-flex rounded-full bg-[#E3F5CE] px-2 py-0.5 text-[10px] font-bold text-[#00543B]">
              {t('common.mobileOnly')}
            </span>
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgFindReplacementPage: React.FC = () => {
  const { id = 's1' } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { t, localizeCandidate } = useI18n();
  const [sent, setSent] = React.useState(false);

  if (sent) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('replacement.reqTitle')} onBack={() => setSent(false)} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[660px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="send" size={26} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('replacement.invitesSent')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('replacement.waitingVol')}
          </p>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate(`/organizer/shift/${id}`)}>
              {t('shifts.backToShift')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('common.findReplacement')} onBack={() => navigate(`/organizer/shift/${id}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {t('replacement.title')}
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {t('chat.metaLogistics')}  ·  08:00 – 12:00
        </p>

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
                    setSent(true);
                    showToast(t('toast.inviteSent', { name: c.shortName }));
                  }}
                >
                  {t('common.invite')}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              setSent(true);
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

export const OrgConfirmationPage: React.FC = () => {
  const { type = 'approved' } = useParams();
  const navigate = useNavigate();
  const { orgAccessRequests } = useApp();
  const { t } = useI18n();
  const remaining = orgAccessRequests.filter((r) => r.status === 'Pending').length;

  const configs: Record<
    string,
    { title: string; desc: string; label: string; value: string; cta: string; to: string }
  > = {
    approved: {
      title: t('confirm.approvedTitle'),
      desc: t('confirm.approvedDesc'),
      label: t('nav.accessRequests'),
      value: remaining === 0 ? t('confirm.allHandled') : t('confirm.remaining', { n: remaining }),
      cta: t('confirm.backToRequests'),
      to: '/organizer/access-requests',
    },
    declined: {
      title: t('confirm.declinedTitle'),
      desc: t('confirm.declinedDesc'),
      label: t('nav.accessRequests'),
      value: remaining === 0 ? t('confirm.allHandled') : t('confirm.remaining', { n: remaining }),
      cta: t('confirm.backToRequests'),
      to: '/organizer/access-requests',
    },
    export: {
      title: t('confirm.exportTitle'),
      desc: t('confirm.exportDesc'),
      label: t('confirm.fileLabel'),
      value: 'attendance-19-dec.csv',
      cta: t('common.done'),
      to: '/organizer/attendance',
    },
    link: {
      title: t('confirm.linkTitle'),
      desc: t('confirm.linkDesc'),
      label: t('nav.publicSchedule'),
      value: t('auth.heroEventTitle'),
      cta: t('confirm.backToSchedule'),
      to: '/organizer/schedule/published',
    },
  };
  const cfg = configs[type] ?? configs.approved;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('confirm.title')} onBack={() => navigate(cfg.to)} />
      <main className="flex flex-1 flex-col px-5 pt-8 md:mx-auto md:max-w-[640px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-6">
        <div className="mb-6 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
          <Icon name="check_circle" size={32} filled />
        </div>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {cfg.title}
        </h1>
        <p className="mt-2 text-[15px] font-medium text-[#52665D]">{cfg.desc}</p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.organization')}</p>
            <p className="text-[15px] font-bold text-[#102D24]">Relay Chișinău</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{cfg.label}</p>
            <p className="text-[15px] font-bold text-[#102D24]">{cfg.value}</p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate(cfg.to)}>
            {cfg.cta}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    orgNotifPrefs,
    setOrgNotifPref,
    notificationChannels,
    updateNotificationChannels,
    showToast,
  } = useApp();
  const { t, translatePrefKey } = useI18n();

  const ch = notificationChannels.organizer;

  const handleTogglePush = async (enabled: boolean) => {
    if (!enabled) {
      updateNotificationChannels('organizer', { push: false });
      return;
    }
    if (!isPushSupported()) {
      showToast(t('common.pushUnsupported'));
      return;
    }
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      updateNotificationChannels('organizer', { push: true });
      showToast(t('common.pushEnabled'));
    } else {
      updateNotificationChannels('organizer', { push: false });
      showToast(t('common.pushDenied'));
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('common.settings')} onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('common.notifications').toUpperCase()}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {t('nav.leadOrganizer')}  ·  {t('common.deliveryChannels')}
        </p>

        {/* Language Switcher Card */}
        <LanguageSwitcher variant="card" layoutId="lang-org-settings" className="mt-6" />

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
              onChange={(val) => updateNotificationChannels('organizer', { inApp: val })}
              label={t('common.inAppInbox')}
            />
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">{t('common.browserPush')}</p>
              <p className="text-[12px] text-[#52665D]">{t('common.browserPushDesc')}</p>
            </div>
            <Toggle checked={ch.push} onChange={handleTogglePush} label={t('common.browserPush')} />
          </div>
          <div className="py-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold text-[#102D24]">{t('common.emailDigest')}</p>
                <p className="text-[12px] text-[#52665D]">{t('common.emailDigestDesc')}</p>
              </div>
              <Toggle
                checked={ch.email}
                onChange={(val) => updateNotificationChannels('organizer', { email: val })}
                label={t('common.emailDigest')}
              />
            </div>
            {ch.email && (
              <div className="mt-3">
                <Input
                  label={t('common.email')}
                  type="email"
                  value={ch.emailAddress}
                  onChange={(e) =>
                    updateNotificationChannels('organizer', { emailAddress: e.target.value })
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
          {Object.entries(orgNotifPrefs).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">
                {translatePrefKey(label)}
              </span>
              <Toggle
                checked={enabled}
                onChange={(val) => setOrgNotifPref(label, val)}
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
              navigate('/organizer/profile');
            }}
          >
            {t('common.savePrefs')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
