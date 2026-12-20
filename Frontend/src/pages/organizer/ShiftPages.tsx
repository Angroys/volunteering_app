import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Select, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import { api } from '../../lib/api';
import { isoDay } from '../../lib/format';
import type { ShiftItem } from '../../data/types';
import { coverage, FIT, memberTimes, memberTone, shiftLine, useCandidates } from '../shared/staff';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/** A shift as the API wants it back. Times are Chișinău wall-clock time. */
export const shiftBody = (s: ShiftItem) => ({
  event_id: s.eventId,
  task: s.role,
  description: s.task || null,
  starts_at: `${s.startDate}T${s.startTime}`,
  ends_at: `${s.endDate}T${s.endTime}`,
  min_headcount: s.min,
  max_headcount: s.capped ? s.max : null,
  coordinator_id: s.coordinatorId,
  allow_split: s.allowSplit,
});

export const ShiftsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, eventHome } = useApp();
  const ev = activeEvent!;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Shifts')} onBack={() => navigate(eventHome)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[980px] md:w-full md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">{tr('SHIFTS')}</h1>
          <span className="text-[14px] font-semibold text-[#52665D]">{ev.dateShort}</span>
        </div>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">{ev.title}</p>

        <div className="mt-5">
          <Button
            size="lg"
            variant="secondary"
            disabled={!ev.shifts.length}
            onClick={() => navigate('/organizer/auto-assign')}
          >
            {tr('Auto-assign volunteers')}
          </Button>
        </div>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:border-none">
          {ev.shifts.length === 0 && <Empty title={tr('No shifts yet')}>{tr('Add one or import your sheets.')}</Empty>}
          {ev.shifts.map((s) => {
            const badge = coverage(s);
            return (
              <motion.button
                key={s.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(`/organizer/shift/${s.id}`)}
                className="flex flex-col gap-1.5 py-4 text-left md:rounded-[20px] md:border md:border-[#DDE8DF] md:bg-[#F3F8F0]/55 md:p-5 md:hover:bg-[#E3F5CE]/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[17px] font-bold tracking-[-0.02em] text-[#102D24]">
                    {s.role}
                  </span>
                  <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
                </div>
                <div className="flex items-center justify-between text-[13px] font-medium text-[#52665D]">
                  <span>{s.date}  ·  {s.startTime} – {s.endTime}</span>
                  <span className="font-semibold text-[#102D24]">
                    {tr('{0}{1} · Min {2}', s.registered, s.capped && ` / ${s.max}`, s.min)}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              size="md"
              variant="primary"
              onClick={() => navigate('/organizer/shift/new/settings')}
            >
              {tr('+ Add shift')}
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => navigate('/organizer/import')}
            >
              {tr('Import CSV')}
            </Button>
          </div>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftSettingsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, activeEvent, coordinators, act } = useApp();
  const existing = id === 'new' ? null : shifts.find((s) => s.id === id)!;
  const ev = activeEvent!;
  const day = isoDay(ev.startsAt);

  const [role, setRole] = useState(existing?.role ?? '');
  const [startDate, setStartDate] = useState(existing?.startsAt ? existing.startDate : day);
  const [endDate, setEndDate] = useState(existing?.endsAt ? existing.endDate : day);
  const [startTime, setStartTime] = useState(existing?.startsAt ? existing.startTime : '10:00');
  const [endTime, setEndTime] = useState(existing?.endsAt ? existing.endTime : '14:00');
  const [min, setMin] = useState(String(existing?.min ?? 1));
  const [max, setMax] = useState(existing ? (existing.capped ? String(existing.max) : '') : '10');
  const [task, setTask] = useState(existing?.task ?? '');
  const [coordinatorId, setCoordinatorId] = useState(existing?.coordinatorId ?? '');
  const [allowSplit, setAllowSplit] = useState(existing?.allowSplit ?? false);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await act(
      () => api(existing ? `/organizer/shifts/${existing.id}` : '/organizer/shifts', {
        method: existing ? 'PUT' : 'POST',
        body: {
          event_id: existing?.eventId ?? ev.id,
          task: role.trim(),
          description: task.trim() || null,
          starts_at: `${startDate}T${startTime}`,
          ends_at: `${endDate}T${endTime}`,
          min_headcount: Number(min),
          max_headcount: max ? Number(max) : null,
          coordinator_id: coordinatorId || null,
          allow_split: allowSplit,
        },
      }),
      existing ? tr('Shift settings saved') : tr('New shift added')
    );
    setBusy(false);
    if (ok) navigate(existing ? `/organizer/shift/${existing.id}` : '/organizer/shifts');
  };
  const [deleting, setDeleting] = useState(false);
  const remove = async () => {
    navigate('/organizer/shifts');
    if (!(await act(() => api(`/organizer/shifts/${existing!.id}`, { method: 'DELETE' }), tr('Shift deleted')))) {
      navigate(`/organizer/shift/${existing!.id}/settings`);
    }
  };
  // A coordinator who has since lost the role still needs an option to show.
  const known = coordinators.some((c) => c.id === coordinatorId);

  return (
    <PageTransition className="pb-10">
      <TopBar title={tr('Shift settings')} />

      <form onSubmit={handleSave} className="flex flex-col gap-3.5 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[32px] leading-none text-[#102D24]">
          {tr('SHIFT DETAILS')}
        </h1>
        <Input label={tr('Role')} value={role} onChange={(e) => setRole(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Input label={tr('Start date')} type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label={tr('End date')} type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label={tr('Start time')} type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label={tr('End time')} type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label={tr('Minimum')} type="number" min={1} required value={min} onChange={(e) => setMin(e.target.value)} />
          <Input label={tr('Maximum')} type="number" min={Number(min) || 1} placeholder={tr('No limit')} value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <Input label={tr('Your team’s task')} value={task} onChange={(e) => setTask(e.target.value)} />
        <Select label={tr('Coordinator')} value={coordinatorId} onChange={(e) => setCoordinatorId(e.target.value)}>
          <option value="">{tr('Not assigned yet')}</option>
          {coordinatorId && !known && <option value={coordinatorId}>{existing?.coordinator}</option>}
          {coordinators.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>

        <div className="flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3.5">
          <span className="text-[14px] font-bold text-[#102D24]">{tr('Allow split shifts')}</span>
          <Toggle checked={allowSplit} onChange={setAllowSplit} label={tr('Allow split shifts')} />
        </div>

        <Button type="submit" variant="primary" className="mt-3" disabled={busy}>
          {tr('Save shift')}
        </Button>
        {existing && <Button type="button" variant="danger" onClick={() => setDeleting(true)}>{tr('Delete shift')}</Button>}
      </form>
      <ConfirmSheet open={deleting} onClose={() => setDeleting(false)} title={tr('DELETE SHIFT?')} confirm={tr('Delete shift')} keep={tr('Keep shift')} onConfirm={remove}>
        {tr('Everyone on {0} is taken off it and told. This can’t be undone.', role)}
      </ConfirmSheet>
    </PageTransition>
  );
};

export const ShiftOverviewPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, team } = useApp();
  const shift = shifts.find((s) => s.id === id)!;
  const members = team(shift.id);
  const need = Math.max(0, shift.min - shift.registered);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar
        title={tr('Shift overview')}
        onBack={() => navigate('/organizer/shifts')}
        right={
          <button
            type="button"
            onClick={() => navigate(`/organizer/shift/${shift.id}/settings`)}
            className="-my-2.5 py-2.5 text-[14px] font-bold text-[#00543B] cursor-pointer"
          >
            {tr('Edit')}
          </button>
        }
      />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display break-words text-[36px] leading-none text-[#102D24]">
          {shift.role.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[15px] font-semibold text-[#102D24]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {tr('Coordinator · {0}', shift.coordinator || tr('Not assigned yet'))}
        </p>
        <p className="mt-3 text-[14px] font-medium text-[#52665D]">{shift.task}</p>

        <div className="mt-5 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {tr('{0} registered', shift.registered)}
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {shift.ended ? tr('Finished') : need > 0 ? tr('{0} more needed', need) : tr('Covered')}
          </span>
        </div>
        <CapacityBar
          current={shift.registered}
          min={shift.min}
          max={shift.max}
          height="md"
          showLabels
          className="mt-2"
        />

        <div className="mb-2 mt-6 flex items-baseline justify-between">
          <h2 className="font-display text-[17px] leading-none text-[#52665D]">
            {tr('ASSIGNED VOLUNTEERS')}
          </h2>
          <button
            type="button"
            onClick={() => navigate(`/organizer/shift/${shift.id}/team`)}
            className="-my-2.5 py-2.5 text-[13px] font-bold text-[#00543B] cursor-pointer"
          >
            {tr('View all {0}', members.length)}
          </button>
        </div>

        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {members.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody yet.')}</p>}
          {members.slice(0, 3).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => navigate(`/organizer/volunteer/${v.id}`)}
              className="flex items-center justify-between py-3.5 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{memberTimes(v)}</p>
              </div>
              <StatusBadge tone={memberTone(v)}>{v.status}</StatusBadge>
            </button>
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              size="md"
              variant="primary"
              onClick={() => navigate(`/organizer/shift/${shift.id}/assign`)}
            >
              {tr('Add volunteer')}
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}
            >
              {tr('Find replacement')}
            </Button>
          </div>
          <Button
            size="md"
            variant="secondary"
            onClick={() => navigate('/organizer/attendance')}
          >
            {tr('View attendance')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AssignVolunteerPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts } = useApp();
  const shift = shifts.find((s) => s.id === id)!;
  const candidates = useCandidates(shift.id);
  const [query, setQuery] = useState('');

  const matching = (candidates ?? []).filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
  const available = matching.filter((c) => c.fit !== 'overlap');
  const unavailable = matching.filter((c) => c.fit === 'overlap');

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Assign volunteer')} onBack={() => navigate(`/organizer/shift/${shift.id}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('ADD VOLUNTEER')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shiftLine(shift)}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('Search volunteers')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {tr('AVAILABLE')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {candidates && !available.length && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody to add.')}</p>}
          {available.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/organizer/shift/${shift.id}/assign/${c.id}`)}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{c.availability}</p>
              </div>
              <StatusBadge tone={FIT[c.fit].tone}>
                {FIT[c.fit].tag}
              </StatusBadge>
            </button>
          ))}
        </div>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {tr('UNAVAILABLE')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] opacity-75">
          {unavailable.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-4">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{c.availability}</p>
              </div>
              <StatusBadge tone={FIT[c.fit].tone}>
                {FIT[c.fit].tag}
              </StatusBadge>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate(`/organizer/shift/${shift.id}`)}>
            {tr('Back to shift')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AssignmentReviewPage: React.FC = () => {
  const { id, volunteerId } = useParams();
  const navigate = useNavigate();
  const { shifts, act } = useApp();
  const [busy, setBusy] = useState(false);
  const shift = shifts.find((s) => s.id === id)!;
  const candidates = useCandidates(shift.id);
  const person = candidates?.find((c) => c.id === volunteerId);

  if (!person) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={tr('Assignment')} />
        {candidates && <main className="px-5"><Empty title={tr('This person can’t be added to this shift')} /></main>}
      </PageTransition>
    );
  }
  const blocked = person.fit === 'overlap' || shift.full;
  const note = shift.full
    ? [tr('This shift is full'), tr('Raise the maximum in the shift settings first.')]
    : {
        fits: [tr('No scheduling conflicts'), tr('They are free for the whole shift.')],
        unknown: [tr('No times given'), tr('Ask them before you confirm.')],
        outside: [tr('Outside the hours they gave'), tr('Ask them before you confirm.')],
        overlap: [tr('They have another shift then'), tr('Pick somebody else.')],
      }[person.fit];

  const handleConfirm = async () => {
    setBusy(true);
    const ok = await act(
      () => api(`/staff/shifts/${shift.id}/assign`, { body: { volunteer_id: person.id } }),
      tr('{0} assigned to {1}', person.name, shift.role)
    );
    setBusy(false);
    if (ok) navigate(`/organizer/shift/${shift.id}/team`);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Assignment')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[720px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('REVIEW SHIFT')}
        </h1>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Volunteer')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">{person.name}</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Shift')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {shift.role}  ·  {shift.startTime} – {shift.endTime}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Availability')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">{person.availability}</p>
          </div>
        </div>

        <h2 className="font-display mt-6 text-[18px] leading-none text-[#52665D]">
          {tr('AFTER ASSIGNMENT')}
        </h2>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {tr('{0} registered', shift.registered + 1)}
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {tr('{0} more needed', Math.max(0, shift.min - (shift.registered + 1)))}
          </span>
        </div>
        <CapacityBar
          current={shift.registered + 1}
          min={shift.min}
          max={shift.max}
          height="md"
          showLabels
          className="mt-2"
        />

        <div className={`mt-6 flex items-center gap-3 rounded-[18px] p-4 ${person.fit === 'fits' && !shift.full ? 'bg-[#E3F5CE]' : 'bg-[#F3F8F0]'}`}>
          <Icon name={person.fit === 'fits' && !shift.full ? 'check_circle' : 'info'} size={22} className="shrink-0 text-[#00543B]" filled />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">{note[0]}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {note[1]}
            </p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={blocked || busy} onClick={handleConfirm}>
            {tr('Confirm assignment')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
