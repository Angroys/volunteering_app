import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Input } from '../../components/ui/Input';
import { api } from '../../lib/api';
import type { CoordinatorRecord, ShiftItem } from '../../data/types';
import { shiftBody } from './ShiftPages';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { countOnSite, useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

interface Organizer { id: string; name: string; email: string; owner: boolean; me: boolean }

/** Who manages the event. Anyone here can add another organizer. */
const OrganizersSheet: React.FC<{ eventId: string; open: boolean; onClose: () => void }> = ({ eventId, open, onClose }) => {
  const navigate = useNavigate();
  const { act, showToast } = useApp();
  const [organizers, setOrganizers] = React.useState<Organizer[] | null>(null);
  const [email, setEmail] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const path = `/organizer/events/${eventId}/organizers`;

  const load = React.useCallback(
    () => api<{ organizers: Organizer[] }>(path)
      .then((r) => setOrganizers(r.organizers))
      .catch((e: Error) => showToast(e.message, true)),
    [path, showToast]
  );
  useEffect(() => { if (open) void load(); }, [open, load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await act(() => api(path, { body: { email: email.trim() } }), tr('Organizer added'))) {
      setEmail('');
      await load();
    }
    setBusy(false);
  };
  const remove = async (o: Organizer) => {
    setBusy(true);
    const ok = await act(() => api(`${path}/${o.id}`, { method: 'DELETE' }), o.me ? tr('You no longer manage this event') : tr('Organizer removed'));
    if (ok && o.me) return navigate('/organizer');
    if (ok) await load();
    setBusy(false);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={tr('ORGANIZERS')}>
      <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
        {!organizers && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Loading…')}</p>}
        {organizers?.map((o) => (
          <div key={o.id} className="flex items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="break-words text-[15px] font-bold text-[#102D24]">{o.name}{o.me && ` (${tr('You')})`}</p>
              <p className="break-words text-[13px] font-medium text-[#52665D]">{o.email}</p>
              {o.owner && <p className="text-[13px] font-medium text-[#00543B]">{tr('Created the event')}</p>}
            </div>
            {!o.owner && (
              <Button size="sm" variant="outline" fullWidth={false} className="shrink-0" disabled={busy} aria-label={tr('Remove {0}', o.name)} onClick={() => remove(o)}>
                {tr('Remove')}
              </Button>
            )}
          </div>
        ))}
      </div>
      <form onSubmit={add} className="mt-4 flex flex-col gap-2.5">
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr('Organizer’s email')} aria-label={tr('Organizer’s email')} />
        <Button type="submit" variant="primary" disabled={busy || !email.trim()}>{tr('Add organizer')}</Button>
      </form>
    </BottomSheet>
  );
};

export const EventDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { me, managed, roster, setActiveEvent, setCoordinatorEvent, act, joinRequests } = useApp();
  const ev = managed.find((e) => e.id === id)!;

  // The pages linked from here work on this event.
  useEffect(() => setActiveEvent(ev.id), [ev.id, setActiveEvent]);

  const team = roster.filter((r) => ev.shifts.some((s) => s.id === r.shiftId));
  const checkedInCount = countOnSite(team);
  const short = ev.shifts.filter((s) => !s.ended && s.registered < s.min).length;
  const [deleting, setDeleting] = React.useState(false);
  const [organizersOpen, setOrganizersOpen] = React.useState(false);
  const unpublish = () =>
    act(() => api(`/organizer/events/${ev.id}/publish`, { method: 'DELETE' }), tr('Back to draft. Volunteers can’t see it now.'));
  const remove = async () => {
    if (await act(() => api(`/organizer/events/${ev.id}`, { method: 'DELETE' }), tr('Event deleted'))) navigate('/organizer');
  };
  const publish = async () => {
    if (ev.published) return navigate('/organizer/schedule/published');
    const ok = await act(() => api(`/organizer/events/${ev.id}/publish`, { method: 'POST' }), tr('Schedule published!'));
    if (ok) navigate('/organizer/schedule/published');
  };

  const rows = [
    { icon: 'schedule', label: tr('Shifts'), meta: short ? tr('{0} [shift needs|shifts need] people', short) : `${ev.totalShifts}`, to: '/organizer/shifts' },
    {
      icon: 'how_to_reg', label: tr('Requests to join'),
      meta: `${joinRequests.filter((j) => j.shift.eventId === id).length}`, to: '/organizer/access-requests',
    },
    { icon: 'groups', label: tr('Volunteers'), meta: tr('{0} on this event', new Set(team.map((r) => r.id)).size), to: '/organizer/volunteers' },
    { icon: 'auto_awesome', label: tr('Auto-assign volunteers'), meta: '', to: ev.shifts.length ? '/organizer/auto-assign' : '/organizer/shifts' },
    {
      icon: 'badge',
      label: tr('Coordinators'),
      meta: `${new Set(ev.shifts.flatMap((s) => s.coordinatorId ?? [])).size}`,
      to: '/organizer/coordinators',
    },
    { icon: 'group', label: tr('Organizers'), meta: '', to: null },
    { icon: 'fact_check', label: tr('Attendance & hours'), meta: '', to: '/organizer/attendance' },
    { icon: 'public', label: tr('Public schedule'), meta: ev.published ? tr('Live') : tr('Preview'), to: '/organizer/schedule' },
  ];

  return (
    <PageTransition className="pb-10 md:pb-12">
      <TopBar
        title={tr('Event dashboard')}
        onBack={() => navigate('/organizer')}
        right={
          <Button
            variant="primary"
            size="sm"
            fullWidth={false}
            className="max-md:hidden"
            onClick={publish}
          >
            {ev.published ? tr('Share schedule') : tr('Publish schedule')}
          </Button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1040px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
          <div className="h-[112px] w-full overflow-hidden rounded-[22px] md:h-[210px]">
            <img
              src={ev.image}
              alt={ev.title}
              className="h-full w-full object-cover object-top"
            />
          </div>

          <h1 className="mt-3 text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:mt-4 md:text-[28px]">
            {ev.title}
          </h1>
          <p className="text-[14px] font-medium text-[#52665D]">
            {ev.dateShort}  ·  {ev.city}
          </p>

          {/* Key Stats */}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-3 md:mt-5 md:gap-4 md:border-none md:py-0">
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">
                {ev.registered}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('Registered')}</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#00543B]">
                {checkedInCount}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('Checked in')}</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">{ev.missing}</p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('People needed')}</p>
            </div>
          </div>

          {/* Navigation rows */}
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF] md:mt-6 md:grid md:grid-cols-2 md:gap-3 md:divide-y-0 md:border-b-0">
            {rows.map((r) => (
              <motion.button
                key={r.label}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => (r.to ? navigate(r.to) : setOrganizersOpen(true))}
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

          <div className={`mt-4 grid gap-2.5 ${ev.published ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <Button size="sm" variant="outline" aria-label={tr('Edit event')} onClick={() => navigate(`/organizer/event/${ev.id}/edit`)}>{tr('Edit')}</Button>
            {ev.published && <Button size="sm" variant="outline" onClick={unpublish}>{tr('Unpublish')}</Button>}
            <Button size="sm" variant="danger" aria-label={tr('Delete event')} onClick={() => setDeleting(true)}>{tr('Delete')}</Button>
          </div>

          {(me.role === 'admin' || me.role === 'organizer') && (
            <Button size="sm" variant="outline" className="mt-2.5" onClick={() => { setCoordinatorEvent(ev.id); navigate('/coordinator'); }}>
              {tr('Switch to coordinator')}
            </Button>
          )}

          <div className="mt-4 pb-2 md:hidden">
            <Button
              variant="primary"
              onClick={publish}
            >
              {ev.published ? tr('Share schedule') : tr('Publish schedule')}
            </Button>
          </div>
        </div>
      </main>
      <OrganizersSheet eventId={ev.id} open={organizersOpen} onClose={() => setOrganizersOpen(false)} />
      <ConfirmSheet open={deleting} onClose={() => setDeleting(false)} title={tr('DELETE EVENT?')} confirm={tr('Delete event')} keep={tr('Keep event')} onConfirm={remove}>
        {tr('{0} and its {1} [shift|shifts] are removed, and everyone on them is told. This can’t be undone.', ev.title, ev.totalShifts)}
      </ConfirmSheet>
    </PageTransition>
  );
};

export const CoordinatorsPage: React.FC = () => {
  const navigate = useNavigate();
  const { coordinators, activeEvent, eventHome, act } = useApp();
  const ev = activeEvent!;
  const [picking, setPicking] = React.useState<CoordinatorRecord | null>(null);
  const [query, setQuery] = React.useState('');

  const here = (c: CoordinatorRecord) => c.shifts.filter((s) => s.eventId === ev.id);
  const assigned = coordinators.filter((c) => here(c).length);
  const available = coordinators.filter(
    (c) => !here(c).length && c.name.toLowerCase().includes(query.toLowerCase())
  );
  const give = async (shift: ShiftItem) => {
    const c = picking!;
    const ok = await act(
      () => api(`/organizer/shifts/${shift.id}`, { method: 'PUT', body: { ...shiftBody(shift), coordinator_id: c.id } }),
      tr('{0} runs {1}', c.name, shift.role)
    );
    if (ok) setPicking(null);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Coordinators')} onBack={() => navigate(eventHome)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('COORDINATORS')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {ev.title}
        </p>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {tr('ASSIGNED')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {assigned.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody yet.')}</p>}
          {assigned.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setPicking(c)}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{here(c).map((s) => `${s.role} ${s.startTime}`).join('  ·  ')}</p>
              </div>
              <Icon name="chevron_right" size={21} className="text-[#102D24]" />
            </button>
          ))}
        </div>

        <h2 className="font-display mb-2.5 mt-7 text-[17px] leading-none text-[#52665D]">
          {tr('AVAILABLE')}
        </h2>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('Search approved coordinators')}
          className="mb-3 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {available.length === 0 && (
            <p className="py-4 text-[13px] font-medium text-[#52665D]">
              {tr('Nobody else. Approve coordinators under Profile → Access requests.')}
            </p>
          )}
          {available.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-4">
              <div>
                <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{c.shifts.length ? tr('{0} at other events', c.shifts.length) : tr('No shifts yet')}</p>
              </div>
              <Button
                size="sm"
                variant="lime"
                fullWidth={false}
                onClick={() => setPicking(c)}
              >
                {tr('Assign')}
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/shifts')}>
            {tr('Manage shifts')}
          </Button>
        </div>
        </div>
      </main>

      <BottomSheet open={!!picking} onClose={() => setPicking(null)} title={tr('PICK A SHIFT')}>
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {ev.shifts.length === 0 && <p className="py-4 text-[14px] font-medium text-[#52665D]">{tr('This event has no shifts yet.')}</p>}
          {ev.shifts.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={s.coordinatorId === picking?.id || !s.startsAt || !s.endsAt}
              onClick={() => give(s)}
              className="py-4 text-left cursor-pointer disabled:cursor-default disabled:opacity-50"
            >
              <p className="text-[15px] font-bold text-[#102D24]">{s.role}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {s.date}  ·  {s.startTime} – {s.endTime}  ·  {s.coordinator || tr('No coordinator')}
              </p>
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
