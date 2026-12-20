import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const EventDashboardPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    events,
    activeEventId,
    setActiveEventId,
    shifts,
    volunteers,
    coordinators,
    setSchedulePublished,
    toggleEventPublished,
    deleteEvent,
    showToast,
  } = useApp();
  const { t, localizeEvent } = useI18n();

  const [deleteSheet, setDeleteSheet] = useState(false);

  const rawEvent = events.find((e) => e.id === id) ?? events.find((e) => e.id === activeEventId) ?? events[0];
  const event = rawEvent ? localizeEvent(rawEvent) : undefined;

  useEffect(() => {
    if (rawEvent && rawEvent.id !== activeEventId) {
      setActiveEventId(rawEvent.id);
    }
  }, [rawEvent?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event || !rawEvent) {
    return (
      <PageTransition className="pb-12">
        <TopBar title={t('org.dashboardTitle')} onBack={() => navigate('/organizer')} />
        <main className="px-5 md:mx-auto md:max-w-[640px]">
          <div className="rounded-[24px] border border-[#DDE8DF] bg-[#F3F8F0] p-8 text-center">
            <p className="font-display text-[26px] text-[#102D24]">{t('org.eventNotFound')}</p>
            <Button variant="primary" size="md" className="mt-4" onClick={() => navigate('/organizer')}>
              {t('org.backToEvents')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  const eventShifts = shifts.filter((s) => s.eventId === event.id);
  const shortShifts = eventShifts.filter((s) => s.registered < s.min).length;
  const totalRegistered = eventShifts.reduce((acc, s) => acc + s.registered, 0);
  const unfilledSpots = eventShifts.reduce((acc, s) => acc + Math.max(0, s.min - s.registered), 0);
  const checkedInCount = volunteers.filter((v) => v.status === 'Present').length;

  const rows = [
    {
      icon: 'schedule',
      label: t('nav.shifts'),
      meta: shortShifts > 0 ? t('org.shortMeta', { n: shortShifts }) : t('org.okMeta', { n: eventShifts.length }),
      to: '/organizer/shifts',
    },
    { icon: 'groups', label: t('nav.volunteers'), meta: `${totalRegistered}`, to: '/organizer/volunteers' },
    {
      icon: 'badge',
      label: t('nav.coordinators'),
      meta: `${coordinators.filter((c) => c.assigned).length}`,
      to: '/organizer/coordinators',
    },
    { icon: 'fact_check', label: t('nav.attendanceHours'), meta: t('common.live'), to: '/organizer/attendance' },
    { icon: 'public', label: t('nav.publicSchedule'), meta: event.published ? t('common.live') : t('common.hidden'), to: '/organizer/schedule' },
  ];

  const handleDelete = () => {
    deleteEvent(event.id);
    showToast(t('toast.eventDeleted'));
    setDeleteSheet(false);
    navigate('/organizer');
  };

  return (
    <PageTransition className="pb-32 md:pb-12">
      <TopBar
        title={t('org.dashboardTitle')}
        onBack={() => navigate('/organizer')}
        right={
          <Button
            variant="primary"
            size="sm"
            fullWidth={false}
            className="hidden md:inline-flex"
            onClick={() => {
              setSchedulePublished(true);
              showToast(t('toast.schedulePublished'));
              navigate('/organizer/schedule/published');
            }}
          >
            {t('org.publishSchedule')}
          </Button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1040px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
          <div className="relative h-[132px] w-full overflow-hidden rounded-[22px] md:h-[210px]">
            <img
              src={event.image}
              alt={event.title}
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute left-3 top-3 flex gap-2">
              <StatusBadge tone={event.published ? 'confirmed' : 'pending'}>
                {event.published ? t('common.published') : t('org.draftHiddenBadge')}
              </StatusBadge>
              {event.ageRestriction && (
                <StatusBadge tone="restricted">{event.ageRestriction}</StatusBadge>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-3 md:mt-4">
            <div>
              <h1 className="text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[28px]">
                {event.title}
              </h1>
              <p className="text-[14px] font-medium text-[#52665D]">
                {event.dateShort}  ·  {event.timeRange}  ·  {event.city}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                fullWidth={false}
                onClick={() => navigate(`/organizer/event/${event.id}/edit`)}
              >
                <Icon name="edit" size={16} className="mr-1" />
                {t('common.edit')}
              </Button>
              <Button
                variant={event.published ? 'secondary' : 'lime'}
                size="sm"
                fullWidth={false}
                onClick={() => {
                  toggleEventPublished(event.id);
                  showToast(event.published ? t('toast.eventNowDraft') : t('toast.eventNowPublished'));
                }}
              >
                {event.published ? t('org.unpublish') : t('org.publishEvent')}
              </Button>
              <button
                type="button"
                onClick={() => setDeleteSheet(true)}
                className="inline-flex h-[38px] items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[13px] font-bold text-[#B42318] cursor-pointer"
              >
                <Icon name="delete" size={16} />
                {t('common.delete')}
              </button>
            </div>
          </div>

          {!event.published && (
            <div className="mt-3 flex items-center gap-2.5 rounded-[16px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-2.5">
              <Icon name="visibility_off" size={18} className="shrink-0 text-[#52665D]" />
              <p className="text-[12px] font-medium text-[#52665D]">
                {t('org.draftBanner')}
              </p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-3 md:mt-5 md:gap-4 md:border-none md:py-0">
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">
                {totalRegistered}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('org.registeredStat')}</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#00543B]">
                {checkedInCount}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('org.checkedInStat')}</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">
                {unfilledSpots}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('org.unfilledSpots')}</p>
            </div>
          </div>

          <div className="flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF] md:mt-6 md:grid md:grid-cols-2 md:gap-3 md:divide-y-0 md:border-b-0">
            {rows.map((r) => (
              <motion.button
                key={r.to}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(r.to)}
                className="flex items-center gap-3.5 py-3 text-left md:rounded-[18px] md:border md:border-[#DDE8DF] md:bg-[#F3F8F0]/55 md:p-4 md:hover:bg-[#E3F5CE]/45 transition-colors cursor-pointer"
              >
                <div className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={r.icon} size={20} />
                </div>
                <span className="flex-1 text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {r.label}
                </span>
                <span className="text-[13px] font-bold text-[#00543B]">{r.meta}</span>
                <Icon name="chevron_right" size={20} className="text-[#102D24]" />
              </motion.button>
            ))}
          </div>

          <div className="mt-4 pb-2 md:hidden">
            <Button
              variant="primary"
              onClick={() => {
                setSchedulePublished(true);
                showToast(t('toast.schedulePublished'));
                navigate('/organizer/schedule/published');
              }}
            >
              {t('org.publishSchedule')}
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title={t('org.deleteEventTitle')}
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('org.deleteEventDesc', { title: event.title, n: eventShifts.length })}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleDelete}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            {t('org.confirmDeleteEvent')}
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const CoordinatorsPage: React.FC = () => {
  const navigate = useNavigate();
  const { coordinators, toggleCoordinatorAssigned, activeEventId, showToast } = useApp();
  const { t, localizeCoordinatorAssignment } = useI18n();
  const [query, setQuery] = React.useState('');

  const assigned = coordinators.filter((c) => c.assigned);
  const available = coordinators.filter(
    (c) => !c.assigned && c.name.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.coordinators')} onBack={() => navigate(`/organizer/event/${activeEventId}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('org.coordinatorsTitle')}
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            {t('org.coordinatorsDesc')}
          </p>

          <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
            {t('org.assignedSection')}
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {assigned.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">
                    {localizeCoordinatorAssignment(c.assignment)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  fullWidth={false}
                  onClick={() => {
                    toggleCoordinatorAssigned(c.id);
                    showToast(t('toast.coordUnassigned', { name: c.name }));
                  }}
                >
                  {t('common.remove')}
                </Button>
              </div>
            ))}
          </div>

          <h2 className="font-display mb-2.5 mt-7 text-[17px] leading-none text-[#52665D]">
            {t('org.availableSection')}
          </h2>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('org.searchCoordsPh')}
            className="mb-3 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
          />
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {available.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">
                    {localizeCoordinatorAssignment(c.assignment)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="lime"
                  fullWidth={false}
                  onClick={() => {
                    toggleCoordinatorAssigned(c.id);
                    showToast(t('toast.coordAssigned', { name: c.name }));
                  }}
                >
                  {t('common.assign')}
                </Button>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate('/organizer/shifts')}>
              {t('org.manageShifts')}
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
