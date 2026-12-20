import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const OrganizerHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { events, shifts, setActiveEventId, resetDraftEventForm } = useApp();
  const { t, localizeEvent, translateUserRole } = useI18n();
  const primaryRaw = events[0];
  const primary = primaryRaw ? localizeEvent(primaryRaw) : undefined;
  const secondary = events.slice(1).map(localizeEvent);

  const getEventStats = (eventId: string) => {
    const evShifts = shifts.filter((s) => s.eventId === eventId);
    const totalShifts = evShifts.length;
    const covered = evShifts.filter((s) => s.registered >= s.min).length;
    const needed = evShifts.reduce((acc, s) => acc + Math.max(0, s.min - s.registered), 0);
    const registered = evShifts.reduce((acc, s) => acc + s.registered, 0);
    return { totalShifts, covered, needed, registered };
  };

  const openEvent = (id: string) => {
    setActiveEventId(id);
    navigate(`/organizer/event/${id}`);
  };

  const startCreate = () => {
    resetDraftEventForm();
    navigate('/organizer/create-event');
  };

  const primaryStats = primary ? getEventStats(primary.id) : null;
  const draftCount = events.filter((e) => !e.published).length;

  return (
    <PageTransition className="pb-32 md:pb-12">
      <BrandHeader
        right={
          <span className="text-[14px] font-bold tracking-[-0.02em] text-[#102D24]">
            {translateUserRole('organizer')}
          </span>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1120px] md:px-8 md:py-8">
        <div className="mb-4 flex items-center justify-between gap-4 md:mb-6">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-[34px] leading-none text-[#102D24] md:text-[40px]">
              {t('org.myEvents')}
            </h1>
            <span className="text-[14px] font-bold tracking-[-0.02em] text-[#52665D]">
              {draftCount > 0
                ? t('org.totalDraft', { total: events.length, draft: draftCount })
                : t('org.totalOnly', { total: events.length })}
            </span>
          </div>
          <Button
            variant="primary"
            size="md"
            fullWidth={false}
            className="hidden md:inline-flex"
            onClick={startCreate}
          >
            {t('org.createEventBtn')}
          </Button>
        </div>

        {!primary ? (
          <div className="rounded-[28px] border border-[#DDE8DF] bg-[#F3F8F0] p-8 text-center">
            <p className="font-display text-[26px] text-[#102D24]">{t('org.noEventsTitle')}</p>
            <p className="mt-2 text-[14px] font-medium text-[#52665D]">
              {t('org.noEventsDesc')}
            </p>
            <div className="mt-5 inline-block">
              <Button variant="primary" size="md" fullWidth={false} onClick={startCreate}>
                {t('org.createEventBtn')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => openEvent(primary.id)}
              className="block w-full text-left cursor-pointer lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-5"
            >
              <div className="relative h-[174px] w-full overflow-hidden rounded-[22px] md:h-[260px]">
                <img
                  src={primary.image}
                  alt={primary.title}
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute left-3 top-3 flex gap-2">
                  <StatusBadge tone={primary.published ? 'confirmed' : 'pending'}>
                    {primary.published ? t('common.published') : t('common.draft')}
                  </StatusBadge>
                  {primary.ageRestriction && (
                    <StatusBadge tone="restricted">{primary.ageRestriction}</StatusBadge>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[26px]">
                  {primary.title}
                </h2>
                <Icon name="arrow_forward" size={23} className="text-[#102D24]" />
              </div>
              <p className="mt-1 text-[15px] font-medium text-[#52665D]">
                {primary.dateShort}  ·  {primary.timeRange}  ·  {primary.city}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {t('org.shiftsCovered', {
                    covered: primaryStats?.covered ?? 0,
                    total: primaryStats?.totalShifts ?? 0,
                  })}
                </span>
                <span
                  className={`text-[14px] font-bold tracking-[-0.02em] ${
                    (primaryStats?.needed ?? 0) > 0 ? 'text-[#B42318]' : 'text-[#00543B]'
                  }`}
                >
                  {(primaryStats?.needed ?? 0) > 0
                    ? t('common.moreNeeded', { n: primaryStats?.needed ?? 0 })
                    : t('org.allMinsMet')}
                </span>
              </div>
            </motion.button>

            <div className="my-5 h-px w-full bg-[#DDE8DF] lg:hidden" />

            <div className="flex flex-col gap-4 lg:col-span-5 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
              <h3 className="hidden lg:block font-display text-[22px] leading-none text-[#102D24] mb-1">
                {t('org.allOtherEvents')}
              </h3>
              {secondary.length === 0 ? (
                <p className="text-[13px] font-medium text-[#52665D]">
                  {t('org.noOtherEvents')}
                </p>
              ) : (
                secondary.map((ev) => {
                  const st = getEventStats(ev.id);
                  return (
                    <motion.button
                      key={ev.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => openEvent(ev.id)}
                      className="flex w-full items-center gap-4 text-left hover:bg-[#F3F8F0]/70 rounded-[18px] md:p-2 md:-mx-2 transition-colors cursor-pointer"
                    >
                      <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[18px]">
                        <img
                          src={ev.image}
                          alt={ev.title}
                          className="h-full w-full object-cover"
                        />
                        {!ev.published && (
                          <span className="absolute bottom-1 left-1 rounded-full bg-[#102D24]/85 px-2 py-0.5 text-[10px] font-bold text-white">
                            {t('common.draft')}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[17px] font-bold tracking-[-0.02em] text-[#102D24]">
                          {ev.title}
                        </p>
                        <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
                          {ev.dateShort}  ·  {ev.timeRange}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-bold tracking-[-0.02em] text-[#00543B]">
                            {t('org.shiftsCovered', { covered: st.covered, total: st.totalShifts })}
                          </span>
                          <StatusBadge tone={ev.published ? 'confirmed' : 'pending'}>
                            {ev.published ? t('common.live') : t('common.draft')}
                          </StatusBadge>
                          {ev.ageRestriction && (
                            <StatusBadge tone="restricted">{ev.ageRestriction}</StatusBadge>
                          )}
                        </div>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="mt-10 md:hidden">
          <Button variant="primary" onClick={startCreate}>
            {t('org.createEventBtn')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
