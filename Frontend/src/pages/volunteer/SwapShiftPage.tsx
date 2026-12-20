import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const SwapShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    events,
    registeredEventIds,
    swapRequests,
    friends,
    canJoinEvent,
    createShiftSwap,
    respondToShiftSwap,
    cancelShiftSwap,
    showToast,
  } = useApp();
  const { t, localizeEvent, translateStatus } = useI18n();

  const publishedEvents = events.filter((e) => e.published).map(localizeEvent);
  const myEvents = publishedEvents.filter((e) => registeredEventIds.includes(e.id));
  const otherEvents = publishedEvents.filter((e) => !registeredEventIds.includes(e.id));
  const friendNames = friends.filter((f) => f.status === 'friend').map((f) => f.name);

  const [mode, setMode] = useState<'direct' | 'open'>('direct');
  const [fromEventId, setFromEventId] = useState(myEvents[0]?.id ?? '');
  const [targetEventId, setTargetEventId] = useState(otherEvents[0]?.id ?? publishedEvents[0]?.id ?? '');
  const [targetVolunteer, setTargetVolunteer] = useState(friendNames[0] ?? 'Lia D.');

  const rawTargetEvent = events.find((e) => e.id === targetEventId);
  const targetCheck = rawTargetEvent
    ? canJoinEvent(rawTargetEvent)
    : { ok: false, reason: t('swap.selectTarget') };

  const incoming = swapRequests.filter((sw) => sw.incoming);
  const outgoing = swapRequests.filter((sw) => !sw.incoming);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromEventId || !targetEventId) return;
    if (!targetCheck.ok) {
      showToast(targetCheck.reason ?? t('toast.cannotSwap'));
      return;
    }
    createShiftSwap({
      fromEventId,
      targetEventId,
      targetVolunteerName: targetVolunteer,
      mode,
    });
    showToast(mode === 'open' ? t('toast.swapPosted') : t('toast.swapSent', { name: targetVolunteer }));
  };

  return (
    <PageTransition className="pb-12">
      <TopBar title={t('vol.swapShift')} onBack={() => navigate('/volunteer/my-events')} />

      <main className="px-5 md:mx-auto md:max-w-[920px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-4 lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6"
          >
            <h1 className="font-display text-[34px] leading-none text-[#102D24]">
              {t('swap.title')}
            </h1>
            <p className="text-[14px] font-medium text-[#52665D]">
              {t('swap.desc')}
            </p>

            {myEvents.length === 0 ? (
              <div className="rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
                <p className="text-[14px] font-bold text-[#102D24]">
                  {t('swap.noShifts')}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  fullWidth={false}
                  className="mt-3"
                  onClick={() => navigate('/volunteer')}
                >
                  {t('myEvents.browseEvents')}
                </Button>
              </div>
            ) : (
              <>
                <SegmentedControl
                  layoutId="swap-mode-switch"
                  value={mode}
                  onChange={setMode}
                  activeColor="ink"
                  options={[
                    { value: 'direct', label: t('swap.direct') },
                    { value: 'open', label: t('swap.openBoard') },
                  ]}
                />

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[13px] font-semibold text-[#102D24]">
                    {t('swap.giveUpLabel')}
                  </label>
                  <select
                    value={fromEventId}
                    onChange={(e) => setFromEventId(e.target.value)}
                    className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[14px] font-medium text-[#102D24]"
                  >
                    {myEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} · {ev.dateShort} ({ev.timeRange})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[13px] font-semibold text-[#102D24]">
                    {t('swap.takeLabel')}
                  </label>
                  <select
                    value={targetEventId}
                    onChange={(e) => setTargetEventId(e.target.value)}
                    className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[14px] font-medium text-[#102D24]"
                  >
                    {publishedEvents.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} · {ev.dateShort} {ev.ageRestriction ? `(${ev.ageRestriction})` : ''}
                      </option>
                    ))}
                  </select>
                  {!targetCheck.ok && rawTargetEvent && (
                    <span className="text-[12px] font-semibold text-[#B91C1C]">
                      {targetCheck.reason}
                    </span>
                  )}
                </div>

                {mode === 'direct' && (
                  <div className="flex flex-col gap-[6px]">
                    <label className="text-[13px] font-semibold text-[#102D24]">
                      {t('swap.partnerLabel')}
                    </label>
                    <select
                      value={targetVolunteer}
                      onChange={(e) => setTargetVolunteer(e.target.value)}
                      className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[14px] font-medium text-[#102D24]"
                    >
                      {(friendNames.length > 0 ? friendNames : ['Lia D.', 'Elena R.']).map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <Button type="submit" variant="primary" disabled={!targetCheck.ok}>
                  {mode === 'open' ? t('swap.postOffer') : t('swap.sendRequest')}
                </Button>
              </>
            )}
          </form>

          {/* Swap Requests List */}
          <div className="mt-6 flex flex-col gap-5 lg:col-span-5 lg:mt-0 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <section>
              <h2 className="font-display text-[20px] leading-none text-[#102D24]">
                {t('swap.incomingTitle')}
              </h2>
              <div className="mt-3 flex flex-col gap-2.5">
                {incoming.length === 0 ? (
                  <p className="text-[13px] font-medium text-[#52665D]">{t('swap.noIncoming')}</p>
                ) : (
                  incoming.map((sw) => {
                    const rawFrom = events.find((e) => e.id === sw.fromEventId);
                    const rawTarget = events.find((e) => e.id === sw.targetEventId);
                    const fromEv = rawFrom ? localizeEvent(rawFrom) : undefined;
                    const targetEv = rawTarget ? localizeEvent(rawTarget) : undefined;
                    return (
                      <div
                        key={sw.id}
                        className="rounded-[18px] border border-[#DDE8DF] bg-[#E3F5CE]/65 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[14px] font-bold text-[#102D24]">
                              {t('swap.offersShift', {
                                name: sw.fromVolunteerName,
                                shift: fromEv?.title ?? t('common.shift'),
                              })}
                            </p>
                            <p className="mt-0.5 text-[12px] font-medium text-[#52665D]">
                              {t('swap.forYourShift', {
                                shift: targetEv?.title ?? t('common.shift'),
                                time: sw.createdAt,
                              })}
                            </p>
                          </div>
                          <StatusBadge
                            tone={
                              sw.status === 'Accepted'
                                ? 'checked-in'
                                : sw.status === 'Declined'
                                ? 'error'
                                : 'pending'
                            }
                          >
                            {translateStatus(sw.status)}
                          </StatusBadge>
                        </div>
                        {sw.status === 'Pending' && (
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                respondToShiftSwap(sw.id, 'Accepted');
                                showToast(t('toast.swapAccepted'));
                              }}
                            >
                              {t('common.accept')}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                respondToShiftSwap(sw.id, 'Declined');
                                showToast(t('toast.swapDeclined'));
                              }}
                            >
                              {t('common.decline')}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            <section>
              <h2 className="font-display text-[20px] leading-none text-[#102D24]">
                {t('swap.outgoingTitle')}
              </h2>
              <div className="mt-3 flex flex-col gap-2.5">
                {outgoing.length === 0 ? (
                  <p className="text-[13px] font-medium text-[#52665D]">
                    {t('swap.noOutgoing')}
                  </p>
                ) : (
                  outgoing.map((sw) => {
                    const rawFrom = events.find((e) => e.id === sw.fromEventId);
                    const rawTarget = events.find((e) => e.id === sw.targetEventId);
                    const fromEv = rawFrom ? localizeEvent(rawFrom) : undefined;
                    const targetEv = rawTarget ? localizeEvent(rawTarget) : undefined;
                    return (
                      <div
                        key={sw.id}
                        className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <Icon name="swap_horiz" size={20} className="mt-0.5 text-[#00543B]" />
                            <div>
                              <p className="text-[14px] font-bold text-[#102D24]">
                                {fromEv?.title ?? t('common.shift')} → {targetEv?.title ?? t('common.shift')}
                              </p>
                              <p className="text-[12px] font-medium text-[#52665D]">
                                {t('swap.toPartner', {
                                  name: sw.targetVolunteerName,
                                  time: sw.createdAt,
                                })}
                              </p>
                            </div>
                          </div>
                          <StatusBadge
                            tone={sw.status === 'Cancelled' ? 'checked-out' : 'pending'}
                          >
                            {translateStatus(sw.status)}
                          </StatusBadge>
                        </div>
                        {sw.status === 'Pending' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3"
                            onClick={() => {
                              cancelShiftSwap(sw.id);
                              showToast(t('toast.swapCancelled'));
                            }}
                          >
                            {t('swap.cancelRequest')}
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
