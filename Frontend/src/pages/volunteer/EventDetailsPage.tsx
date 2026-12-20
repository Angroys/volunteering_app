import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const EventDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { events, registeredEventIds, canJoinEvent, leaveEvent, showToast } = useApp();
  const { t, localizeEvent } = useI18n();
  const [leaveOpen, setLeaveOpen] = useState(false);

  const rawEv = events.find((e) => e.id === id);

  if (!rawEv || !rawEv.published) {
    return (
      <PageTransition className="pb-28 md:pb-12">
        <TopBar title={t('vol.eventDetails')} onBack={() => navigate('/volunteer')} />
        <main className="mx-auto flex max-w-[540px] flex-col items-center px-5 py-16 text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#F3F8F0] text-[#52665D]">
            <Icon name="visibility_off" size={30} />
          </div>
          <h1 className="font-display text-[32px] leading-none text-[#102D24]">
            {t('vol.eventUnavailable')}
          </h1>
          <p className="mt-2.5 text-[14px] font-medium text-[#52665D]">
            {t('vol.eventUnavailableDesc')}
          </p>
          <Button
            variant="primary"
            className="mt-6"
            fullWidth={false}
            onClick={() => navigate('/volunteer')}
          >
            {t('vol.backToEvents')}
          </Button>
        </main>
      </PageTransition>
    );
  }

  const ev = localizeEvent(rawEv);
  const isRegistered = registeredEventIds.includes(rawEv.id);
  const joinCheck = canJoinEvent(rawEv);
  const moreNeeded = Math.max(0, rawEv.min - rawEv.registered);

  return (
    <PageTransition className="pb-28 md:pb-12">
      <TopBar title={t('vol.eventDetails')} onBack={() => navigate('/volunteer')} />

      <main className="px-5 md:mx-auto md:max-w-[1080px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Left details column */}
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="mt-1 h-[128px] w-full overflow-hidden rounded-[24px] md:mt-0 md:h-[260px]">
              <img
                src={ev.image}
                alt={ev.title}
                className="h-full w-full object-cover object-top"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <h2 className="text-[25px] font-bold leading-tight tracking-[-0.02em] text-[#102D24] md:text-[30px]">
                {ev.title}
              </h2>
              {ev.ageRestriction && (
                <span className="rounded-full bg-[#102D24] px-3 py-1 text-[11px] font-bold text-white">
                  {t('vol.ageOnly', { age: ev.ageRestriction })}
                </span>
              )}
            </div>
            <p className="mt-1 text-[14px] font-semibold text-[#102D24] lg:hidden">
              {ev.dateShort}   ·   {ev.timeRange}   ·   {ev.duration}
            </p>

            <div className="mt-5 flex items-baseline justify-between">
              <h3 className="font-display text-[21px] leading-none text-[#102D24]">
                {t('vol.yourTask')}
              </h3>
              <span className="text-[14px] font-semibold text-[#52665D]">{ev.role}</span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed font-medium text-[#52665D] md:text-[15px]">
              {ev.taskDescription}
            </p>

            <h3 className="font-display mt-6 text-[21px] leading-none text-[#102D24]">
              {t('vol.meetingPoint')}
            </h3>
            <p className="mt-2 text-[14px] font-semibold text-[#102D24]">
              {ev.meetingPoint}
            </p>

            <div className="mt-3">
              <ChisinauMap
                height={180}
                compact
                showCityPill={false}
                showUserLocation={false}
                pins={[
                  {
                    id: ev.id,
                    label: ev.title,
                    icon: ev.mapPin.icon,
                    color: ev.mapPin.color,
                    x: 24,
                    y: 44,
                  },
                ]}
              />
            </div>
          </div>

          {/* Right sticky registration card */}
          <div className="mt-5 lg:col-span-5 lg:sticky lg:top-6 lg:mt-0 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="hidden lg:block mb-5 border-b border-[#DDE8DF] pb-4">
              <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B]">
                {t('vol.shiftSummary')}
              </p>
              <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">
                {ev.dateShort}
              </p>
              <p className="text-[15px] font-medium text-[#52665D]">
                {ev.timeRange}   ·   {ev.duration}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex rounded-full bg-[#E3F5CE] px-3 py-1 text-[12px] font-bold text-[#00543B]">
                  {ev.role}
                </span>
                {ev.ageRestriction && (
                  <span className="inline-flex rounded-full bg-[#102D24] px-3 py-1 text-[12px] font-bold text-white">
                    {ev.ageRestriction}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                {t('vol.registeredCount', { n: ev.registered })}
              </span>
              <span className="text-[14px] font-bold tracking-[-0.02em] text-[#00543B]">
                {moreNeeded > 0 ? t('common.moreNeeded', { n: moreNeeded }) : t('common.minCovered')}
              </span>
            </div>

            <CapacityBar
              current={ev.registered}
              min={ev.min}
              max={ev.max}
              height="md"
              showLabels
              className="mt-2.5"
            />

            {!isRegistered && !joinCheck.ok && (
              <div className="mt-4 rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-[13px] font-medium text-[#B91C1C]">
                <p className="font-bold">{joinCheck.reason}</p>
                {ev.ageRestriction === '18+' && (
                  <button
                    type="button"
                    onClick={() => navigate('/volunteer/profile/edit')}
                    className="mt-1.5 underline font-bold cursor-pointer"
                  >
                    {t('vol.updateAgeInProfile')}
                  </button>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              {isRegistered ? (
                <>
                  <Button
                    variant="primary"
                    onClick={() => navigate(`/volunteer/qr/${ev.id}`)}
                  >
                    {t('vol.viewQrPass')}
                  </Button>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      size="md"
                      variant="outline"
                      onClick={() => navigate('/volunteer/swap-shift')}
                    >
                      {t('vol.swapShift')}
                    </Button>
                    <Button
                      size="md"
                      variant="danger"
                      onClick={() => setLeaveOpen(true)}
                    >
                      {t('vol.leaveShift')}
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  variant="primary"
                  disabled={!joinCheck.ok}
                  onClick={() => navigate(`/volunteer/event/${ev.id}/register`)}
                >
                  {joinCheck.ok
                    ? t('vol.registerBtn')
                    : ev.ageRestriction === '18+'
                    ? t('vol.ageRequiredBtn')
                    : t('vol.unavailableBtn')}
                </Button>
              )}
            </div>
          </div>
        </div>
      </main>

      <BottomSheet open={leaveOpen} onClose={() => setLeaveOpen(false)} title={t('vol.leaveSheetTitle')}>
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('vol.leaveSheetDesc', { title: ev.title })}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button size="md" variant="outline" onClick={() => setLeaveOpen(false)}>
            {t('vol.stayOnShift')}
          </Button>
          <Button
            size="md"
            variant="danger"
            onClick={() => {
              leaveEvent(rawEv.id);
              setLeaveOpen(false);
              showToast(t('toast.leftShift'));
              navigate('/volunteer/my-events');
            }}
          >
            {t('vol.confirmLeave')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
