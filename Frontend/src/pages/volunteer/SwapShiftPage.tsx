import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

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

  const publishedEvents = events.filter((e) => e.published);
  const myEvents = publishedEvents.filter((e) => registeredEventIds.includes(e.id));
  const otherEvents = publishedEvents.filter((e) => !registeredEventIds.includes(e.id));
  const friendNames = friends.filter((f) => f.status === 'friend').map((f) => f.name);

  const [mode, setMode] = useState<'direct' | 'open'>('direct');
  const [fromEventId, setFromEventId] = useState(myEvents[0]?.id ?? '');
  const [targetEventId, setTargetEventId] = useState(otherEvents[0]?.id ?? publishedEvents[0]?.id ?? '');
  const [targetVolunteer, setTargetVolunteer] = useState(friendNames[0] ?? 'Lia D.');

  const targetEvent = events.find((e) => e.id === targetEventId);
  const targetCheck = targetEvent ? canJoinEvent(targetEvent) : { ok: false, reason: 'Select a target shift' };

  const incoming = swapRequests.filter((sw) => sw.incoming);
  const outgoing = swapRequests.filter((sw) => !sw.incoming);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromEventId || !targetEventId) return;
    if (!targetCheck.ok) {
      showToast(targetCheck.reason ?? 'Cannot swap into that shift.');
      return;
    }
    createShiftSwap({
      fromEventId,
      targetEventId,
      targetVolunteerName: targetVolunteer,
      mode,
    });
    showToast(mode === 'open' ? 'Posted to swap board!' : `Swap request sent to ${targetVolunteer}!`);
  };

  return (
    <PageTransition className="pb-12">
      <TopBar title="Swap shift" onBack={() => navigate('/volunteer/my-events')} />

      <main className="px-5 md:mx-auto md:max-w-[920px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          {/* Request Form */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-4 lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6"
          >
            <h1 className="font-display text-[34px] leading-none text-[#102D24]">
              SWAP A SHIFT
            </h1>
            <p className="text-[14px] font-medium text-[#52665D]">
              Trade one of your registered shifts directly with a teammate or post it to the open swap board.
            </p>

            {myEvents.length === 0 ? (
              <div className="rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
                <p className="text-[14px] font-bold text-[#102D24]">
                  You have no registered shifts to swap yet.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  fullWidth={false}
                  className="mt-3"
                  onClick={() => navigate('/volunteer')}
                >
                  Browse events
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
                    { value: 'direct', label: 'Direct swap' },
                    { value: 'open', label: 'Open board' },
                  ]}
                />

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[13px] font-semibold text-[#102D24]">
                    Shift you want to give up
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
                    Shift you want to take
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
                  {!targetCheck.ok && targetEvent && (
                    <span className="text-[12px] font-semibold text-[#B91C1C]">
                      {targetCheck.reason}
                    </span>
                  )}
                </div>

                {mode === 'direct' && (
                  <div className="flex flex-col gap-[6px]">
                    <label className="text-[13px] font-semibold text-[#102D24]">
                      Volunteer to swap with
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
                  {mode === 'open' ? 'Post swap offer' : 'Send swap request'}
                </Button>
              </>
            )}
          </form>

          {/* Swap Requests List */}
          <div className="mt-6 flex flex-col gap-5 lg:col-span-5 lg:mt-0 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <section>
              <h2 className="font-display text-[20px] leading-none text-[#102D24]">
                INCOMING REQUESTS
              </h2>
              <div className="mt-3 flex flex-col gap-2.5">
                {incoming.length === 0 ? (
                  <p className="text-[13px] font-medium text-[#52665D]">No incoming swaps.</p>
                ) : (
                  incoming.map((sw) => {
                    const fromEv = events.find((e) => e.id === sw.fromEventId);
                    const targetEv = events.find((e) => e.id === sw.targetEventId);
                    return (
                      <div
                        key={sw.id}
                        className="rounded-[18px] border border-[#DDE8DF] bg-[#E3F5CE]/65 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[14px] font-bold text-[#102D24]">
                              {sw.fromVolunteerName} offers {fromEv?.title ?? 'shift'}
                            </p>
                            <p className="mt-0.5 text-[12px] font-medium text-[#52665D]">
                              For your {targetEv?.title ?? 'shift'} · {sw.createdAt}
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
                            {sw.status}
                          </StatusBadge>
                        </div>
                        {sw.status === 'Pending' && (
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                respondToShiftSwap(sw.id, 'Accepted');
                                showToast('Shift swap accepted!');
                              }}
                            >
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                respondToShiftSwap(sw.id, 'Declined');
                                showToast('Swap request declined');
                              }}
                            >
                              Decline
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
                YOUR REQUESTS
              </h2>
              <div className="mt-3 flex flex-col gap-2.5">
                {outgoing.length === 0 ? (
                  <p className="text-[13px] font-medium text-[#52665D]">
                    No sent swap requests yet.
                  </p>
                ) : (
                  outgoing.map((sw) => {
                    const fromEv = events.find((e) => e.id === sw.fromEventId);
                    const targetEv = events.find((e) => e.id === sw.targetEventId);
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
                                {fromEv?.title ?? 'Shift'} → {targetEv?.title ?? 'Shift'}
                              </p>
                              <p className="text-[12px] font-medium text-[#52665D]">
                                To {sw.targetVolunteerName} · {sw.createdAt}
                              </p>
                            </div>
                          </div>
                          <StatusBadge
                            tone={sw.status === 'Cancelled' ? 'checked-out' : 'pending'}
                          >
                            {sw.status}
                          </StatusBadge>
                        </div>
                        {sw.status === 'Pending' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3"
                            onClick={() => {
                              cancelShiftSwap(sw.id);
                              showToast('Swap request cancelled');
                            }}
                          >
                            Cancel request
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
