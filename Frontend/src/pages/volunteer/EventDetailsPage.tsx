import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TopBar, useBack } from '../../components/ui/TopBar';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Button } from '../../components/ui/Button';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import type { ShiftItem } from '../../data/types';
import { LeaveSheet } from '../shared/account';
import { useApp } from '../../store/AppContext';
import { api, imageUrl } from '../../lib/api';
import { mapsLink } from '../../lib/maps';
import { tr } from '../../i18n/tr';

export const EventDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const back = useBack('/volunteer');
  const { events, myShifts, me, myRequests, friends, act } = useApp();
  const [photo, setPhoto] = useState('');
  const [leaving, setLeaving] = useState<ShiftItem | null>(null);

  const [params, setParams] = useSearchParams();
  const ev = events.find((e) => e.id === id)!;
  const mine = (s: ShiftItem) => myShifts.some((m) => m.shift.id === s.id);
  const shift =
    ev.shifts.find((s) => s.id === params.get('shift')) ??
    ev.shifts.find((s) => mine(s) && !s.ended) ??
    ev.shifts.find((s) => !s.ended && !s.full) ??
    ev.shifts.find(mine) ??
    ev.shifts[0];
  const selected = useRef<HTMLButtonElement>(null);
  // Moves only the row of shifts: scrollIntoView could move the page too.
  useEffect(() => {
    const row = selected.current?.parentElement;
    if (!selected.current || !row) return;
    const a = selected.current.getBoundingClientRect();
    const b = row.getBoundingClientRect();
    row.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2), behavior: 'smooth' });
  }, [shift?.id]);
  const isRegistered = !!shift && mine(shift);
  const upcoming = !!shift?.startsAt && new Date(shift.startsAt) > new Date();
  const tooYoung = ev.minAge !== null && me.age !== null && me.age < ev.minAge;
  const noAge = ev.minAge !== null && me.age === null;
  const request = shift && myRequests.get(shift.id);
  const going = friends.filter((f) => f.shifts.some((s) => s.event_id === ev.id)).map((f) => f.name);
  const placed = ev.lat !== null && ev.lng !== null;
  const moreNeeded = shift ? Math.max(0, shift.min - shift.registered) : 0;

  return (
    <PageTransition className="pb-10 md:pb-12">
      <TopBar title={tr('Event details')} onBack={back} />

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

            <h2 className="mt-4 text-[25px] font-bold leading-tight tracking-[-0.02em] text-[#102D24] md:text-[30px]">
              {ev.title}
            </h2>
            <p className="mt-1 text-[14px] font-semibold text-[#102D24] lg:hidden">
              {shift ? `${shift.date}   ·   ${shift.startTime} – ${shift.endTime}` : ev.dateShort}
            </p>

            {ev.description && (
              <p className="mt-3 text-[14px] leading-relaxed font-medium text-[#52665D] md:text-[15px]">{ev.description}</p>
            )}

            {ev.photos.length > 0 && (
              <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {ev.photos.map((p, i) => (
                  <button key={p} type="button" onClick={() => setPhoto(p)} className="h-[84px] w-[112px] shrink-0 overflow-hidden rounded-[16px] cursor-pointer md:h-[110px] md:w-[148px]">
                    <img src={imageUrl(p)} alt={tr('Event photo {0}', i + 1)} loading="lazy" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {ev.shifts.length > 1 && (
              <div className="mt-5">
                <h3 className="font-display mb-2 text-[21px] leading-none text-[#102D24]">{tr('PICK A SHIFT')}</h3>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {ev.shifts.map((s) => (
                    <button
                      key={s.id}
                      ref={s.id === shift.id ? selected : undefined}
                      type="button"
                      aria-pressed={s.id === shift.id}
                      onClick={() => setParams({ shift: s.id }, { replace: true })}
                      className={`shrink-0 rounded-[16px] border px-4 py-2.5 text-left cursor-pointer ${
                        s.id === shift.id ? 'border-[#00543B] bg-[#E3F5CE]' : 'border-[#DDE8DF] bg-white'
                      }`}
                    >
                      <span className="block text-[14px] font-bold text-[#102D24]">{s.role}</span>
                      <span className="block text-[12px] font-medium text-[#52665D]">
                        {s.date}  ·  {s.startTime} – {s.endTime}{s.full ? (' '+tr('· Full')) : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex items-baseline justify-between">
              <h3 className="font-display text-[21px] leading-none text-[#102D24]">
                {tr('YOUR TASK')}
              </h3>
              <span className="text-[14px] font-semibold text-[#52665D]">{shift?.role}</span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed font-medium text-[#52665D] md:text-[15px]">
              {shift ? shift.task || tr('Your coordinator will explain the task on site.') : tr('Shifts for this event aren’t ready yet.')}
            </p>

            <h3 className="font-display mt-6 text-[21px] leading-none text-[#102D24]">
              {tr('MEETING POINT')}
            </h3>
            <p className="mt-2 text-[14px] font-semibold text-[#102D24]">
              {ev.meetingPoint}
            </p>

            <a href={mapsLink(placed ? `${ev.lat},${ev.lng}` : `${ev.street || ev.meetingPoint}, ${ev.city}`)} target="_blank" rel="noreferrer"
              className="mt-1 inline-block text-[13px] font-bold text-[#00543B] underline underline-offset-4">
              {tr('Open in Google Maps')}
            </a>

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
                    x: ev.mapPin.x,
                    y: ev.mapPin.y,
                    lat: ev.lat,
                    lng: ev.lng,
                    address: ev.street,
                  },
                ]}
              />
            </div>
          </div>

          {/* Right sticky registration card */}
          <div className="mt-5 lg:col-span-5 lg:sticky lg:top-6 lg:mt-0 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            {!shift ? <Empty title={tr('No shifts yet')} /> : <>
            <div className="hidden lg:block mb-5 border-b border-[#DDE8DF] pb-4">
              <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B]">
                {tr('Shift summary')}
              </p>
              <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">
                {shift.date}
              </p>
              <p className="text-[15px] font-medium text-[#52665D]">
                {shift.startTime} – {shift.endTime}
              </p>
              <div className="mt-3 inline-flex rounded-full bg-[#E3F5CE] px-3 py-1 text-[12px] font-bold text-[#00543B]">
                {shift.role}
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                {tr('{0} registered', shift.registered)}
              </span>
              <span className="text-[14px] font-bold tracking-[-0.02em] text-[#00543B]">
                {moreNeeded > 0 ? tr('{0} more needed', moreNeeded) : tr('Minimum covered')}
              </span>
            </div>

            {going.length > 0 && (
              <p className="mt-1 text-[13px] font-semibold text-[#00543B]">{tr('Friends going: {0}', going.join(', '))}</p>
            )}

            <CapacityBar
              current={shift.registered}
              min={shift.min}
              max={shift.max}
              height="md"
              showLabels
              className="mt-2.5"
            />

            {ev.ageRestriction && (
              <p className={`mt-4 text-[13px] font-bold ${tooYoung ? 'text-[#B91C1C]' : 'text-[#102D24]'}`}>
                {tooYoung ? tr('You have to be {0} or older.', ev.minAge) : tr('{0} only', ev.ageRestriction)}
              </p>
            )}

            <div className="mt-6">
              {isRegistered ? (
                <div className="flex flex-col gap-2.5">
                  <Button variant="secondary" onClick={() => navigate(`/volunteer/qr/${shift.id}`)}>{tr('View QR pass')}</Button>
                  {upcoming && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <Button size="md" variant="outline" onClick={() => navigate(`/volunteer/swap-shift?shift=${shift.id}`)}>{tr('Swap shift')}</Button>
                      <Button size="md" variant="danger" onClick={() => setLeaving(shift)}>{tr('Leave shift')}</Button>
                    </div>
                  )}
                </div>
              ) : request === 'pending' && !shift.ended ? (
                <div className="flex flex-col gap-2.5">
                  <p className="rounded-[18px] bg-[#E3F5CE] p-4 text-[13px] font-semibold text-[#102D24]">{tr('Waiting for the organizer to approve you.')}</p>
                  <Button variant="outline" onClick={() => act(() => api(`/me/requests/${shift.id}`, { method: 'DELETE' }), tr('Request cancelled'))}>{tr('Cancel request')}</Button>
                </div>
              ) : request === 'declined' && !shift.ended ? (
                <Button variant="primary" disabled>{tr('The organizer declined your request')}</Button>
              ) : noAge ? (
                <Button variant="primary" onClick={() => navigate('/volunteer/profile/edit')}>{tr('Add your age to register')}</Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={shift.full || shift.ended || tooYoung}
                  onClick={() => navigate(`/volunteer/event/${ev.id}/register?shift=${shift.id}`)}
                >
                  {shift.ended ? tr('This shift is over') : shift.full ? tr('This shift is full') : tr('Register for this shift')}
                </Button>
              )}
            </div>
            </>}
          </div>
        </div>
      </main>
      <BottomSheet open={!!photo} onClose={() => setPhoto('')} title={tr('Photo')}>
        {photo && <img src={imageUrl(photo)} alt={tr('Photo')} className="max-h-[66dvh] w-full rounded-[18px] object-contain" />}
      </BottomSheet>
      <LeaveSheet shift={leaving} onClose={() => setLeaving(null)} />
    </PageTransition>
  );
};
