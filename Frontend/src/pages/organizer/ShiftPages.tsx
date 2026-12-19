import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { formatAvailabilitySlots } from '../../utils/notifications';

export const ShiftsPage: React.FC = () => {
  const navigate = useNavigate();
  const { shifts, events, activeEventId } = useApp();
  const [showAll, setShowAll] = useState(false);

  const activeEvent = events.find((e) => e.id === activeEventId) ?? events[0];
  const visibleShifts = showAll
    ? shifts
    : shifts.filter((s) => s.eventId === activeEvent?.id);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar
        title="Shifts"
        onBack={() => navigate(activeEvent ? `/organizer/event/${activeEvent.id}` : '/organizer')}
      />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[980px] md:w-full md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-[36px] leading-none text-[#102D24]">SHIFTS</h1>
              <p className="mt-1 text-[14px] font-medium text-[#52665D]">
                {showAll ? 'All events' : activeEvent?.title ?? 'Event'}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold cursor-pointer ${
                  !showAll
                    ? 'bg-[#00543B] text-white'
                    : 'bg-[#F3F8F0] text-[#52665D] border border-[#DDE8DF]'
                }`}
              >
                This event
              </button>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold cursor-pointer ${
                  showAll
                    ? 'bg-[#00543B] text-white'
                    : 'bg-[#F3F8F0] text-[#52665D] border border-[#DDE8DF]'
                }`}
              >
                All ({shifts.length})
              </button>
            </div>
          </div>

          {visibleShifts.length === 0 ? (
            <div className="mt-6 rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-6 text-center">
              <p className="text-[15px] font-bold text-[#102D24]">No shifts for this event yet</p>
              <p className="mt-1 text-[13px] font-medium text-[#52665D]">
                Tap "+ Add shift" below to create one.
              </p>
            </div>
          ) : (
            <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:border-none">
              {visibleShifts.map((s) => {
                const need = s.min - s.registered;
                const badge =
                  s.registered >= s.max
                    ? { text: 'Full', tone: 'restricted' as const }
                    : need > 0
                    ? { text: `Need ${need}`, tone: 'error' as const }
                    : { text: 'Covered', tone: 'confirmed' as const };
                const ev = events.find((e) => e.id === s.eventId);
                return (
                  <motion.button
                    key={s.id}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => navigate(`/organizer/shift/${s.id}`)}
                    className="flex flex-col gap-1.5 py-4 text-left md:rounded-[20px] md:border md:border-[#DDE8DF] md:bg-[#F3F8F0]/55 md:p-5 md:hover:bg-[#E3F5CE]/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[17px] font-bold tracking-[-0.02em] text-[#102D24]">
                        {s.role}
                      </span>
                      <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
                    </div>
                    {showAll && ev && (
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
                        {ev.title}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[13px] font-medium text-[#52665D]">
                      <span>{s.date} · {s.startTime} – {s.endTime}</span>
                      <span className="font-semibold text-[#102D24]">
                        {s.registered} / {s.max}  ·  Min {s.min}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}

          <div className="mt-auto flex flex-col gap-2.5 pt-8">
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                size="md"
                variant="primary"
                onClick={() => navigate('/organizer/shift/new/settings')}
              >
                + Add shift
              </Button>
              <Button
                size="md"
                variant="outline"
                onClick={() => navigate('/organizer/import')}
              >
                Import CSV
              </Button>
            </div>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => navigate('/organizer/auto-assign')}
            >
              Auto-assign volunteers
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftSettingsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    shifts,
    coordinators,
    activeEventId,
    events,
    updateShift,
    addShift,
    deleteShift,
    showToast,
  } = useApp();

  const isNew = id === 'new';
  const existing = shifts.find((s) => s.id === id) ?? shifts[0];
  const activeEvent = events.find((e) => e.id === activeEventId) ?? events[0];

  const [role, setRole] = useState(isNew ? 'Support' : existing?.role ?? 'Support');
  const [startDate, setStartDate] = useState(existing?.startDate ?? '19 Dec 2026');
  const [endDate, setEndDate] = useState(existing?.endDate ?? '19 Dec 2026');
  const [startTime, setStartTime] = useState(isNew ? '10:00' : existing?.startTime ?? '08:00');
  const [endTime, setEndTime] = useState(isNew ? '14:00' : existing?.endTime ?? '12:00');
  const [min, setMin] = useState(String(isNew ? 4 : existing?.min ?? 6));
  const [max, setMax] = useState(String(isNew ? 8 : existing?.max ?? 10));
  const [task, setTask] = useState(isNew ? 'Support shift team operations.' : existing?.task ?? '');
  const [coordinator, setCoordinator] = useState(existing?.coordinator ?? coordinators[0]?.name ?? 'Irina P.');
  const [allowSplit, setAllowSplit] = useState(isNew ? true : existing?.allowSplit ?? true);
  const [deleteSheet, setDeleteSheet] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isNew) {
      addShift({
        eventId: activeEvent?.id ?? 'valea-morilor',
        role,
        date: activeEvent?.dateShort ?? 'Sat, 19 Dec',
        startDate,
        endDate,
        startTime,
        endTime,
        registered: 0,
        min: Number(min) || 4,
        max: Number(max) || 8,
        coordinator,
        task,
        allowSplit,
        volunteersList: [],
      });
      showToast('New shift added');
      navigate('/organizer/shifts');
    } else if (existing) {
      updateShift({
        ...existing,
        role,
        startDate,
        endDate,
        startTime,
        endTime,
        min: Number(min) || existing.min,
        max: Math.max(Number(min) || existing.min, Number(max) || existing.max),
        task,
        coordinator,
        allowSplit,
      });
      showToast('Shift settings saved');
      navigate(`/organizer/shift/${existing.id}`);
    }
  };

  const handleDelete = () => {
    if (!existing) return;
    deleteShift(existing.id);
    setDeleteSheet(false);
    navigate('/organizer/shifts');
  };

  return (
    <PageTransition className="pb-10">
      <TopBar title={isNew ? 'New shift' : 'Shift settings'} />

      <form
        onSubmit={handleSave}
        className="flex flex-col gap-3.5 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8"
      >
        <h1 className="font-display text-[32px] leading-none text-[#102D24]">
          {isNew ? 'ADD SHIFT' : 'SHIFT DETAILS'}
        </h1>
        <Input label="Role" value={role} onChange={(e) => setRole(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="End date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label="End time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Minimum" type="number" min={1} value={min} onChange={(e) => setMin(e.target.value)} />
          <Input label="Maximum" type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <Input label="Your team’s task" value={task} onChange={(e) => setTask(e.target.value)} />

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-[#102D24]">Coordinator</span>
          <select
            value={coordinator}
            onChange={(e) => setCoordinator(e.target.value)}
            className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[15px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
          >
            {coordinators.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name} ({c.assignment})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3.5">
          <span className="text-[14px] font-bold text-[#102D24]">Allow split shifts</span>
          <Toggle checked={allowSplit} onChange={setAllowSplit} label="Allow split shifts" />
        </div>

        <Button type="submit" variant="primary" className="mt-3">
          {isNew ? 'Create shift' : 'Save shift'}
        </Button>

        {!isNew && existing && (
          <button
            type="button"
            onClick={() => setDeleteSheet(true)}
            className="mt-1 flex h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[14px] font-bold text-[#B42318] cursor-pointer"
          >
            <Icon name="delete" size={18} />
            Delete shift
          </button>
        )}
      </form>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title="DELETE SHIFT?"
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          Remove <strong>{existing?.role}</strong> ({existing?.startTime} – {existing?.endTime}) from this event?
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleDelete}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            Yes, delete shift
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            Cancel
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const ShiftOverviewPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, volunteers, deleteShift } = useApp();
  const [deleteSheet, setDeleteSheet] = useState(false);

  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  if (!shift) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Shift overview" onBack={() => navigate('/organizer/shifts')} />
        <main className="px-5">
          <p className="text-[14px] text-[#52665D]">Shift not found.</p>
        </main>
      </PageTransition>
    );
  }

  const need = Math.max(0, shift.min - shift.registered);

  const assignedRecords = shift.volunteersList.map((name) => {
    const match = volunteers.find(
      (v) =>
        v.name.toLowerCase() === name.toLowerCase() ||
        v.shortName.toLowerCase() === name.toLowerCase() ||
        v.name.toLowerCase().startsWith(name.toLowerCase().split(' ')[0])
    );
    return {
      display: match?.shortName ?? name,
      id: match?.id ?? null,
      status: match?.status ?? 'Assigned',
      arrival: match?.checkIn ?? shift.startTime,
    };
  });

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar
        title="Shift overview"
        onBack={() => navigate('/organizer/shifts')}
        right={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/organizer/shift/${shift.id}/settings`)}
              className="text-[14px] font-bold text-[#00543B] cursor-pointer"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteSheet(true)}
              aria-label="Delete shift"
              className="text-[#B42318] cursor-pointer"
            >
              <Icon name="delete" size={20} />
            </button>
          </div>
        }
      />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {shift.role.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[15px] font-semibold text-[#102D24]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Coordinator  ·  {shift.coordinator}
        </p>
        <p className="mt-3 text-[14px] font-medium text-[#52665D]">{shift.task}</p>

        <div className="mt-5 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {shift.registered} registered
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {need > 0 ? `${need} more needed` : 'Covered'}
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
            ASSIGNED VOLUNTEERS
          </h2>
          <button
            type="button"
            onClick={() => navigate(`/organizer/shift/${shift.id}/team`)}
            className="text-[13px] font-bold text-[#00543B] cursor-pointer"
          >
            View all {shift.volunteersList.length}
          </button>
        </div>

        {assignedRecords.length === 0 ? (
          <p className="rounded-[16px] bg-[#F3F8F0] p-4 text-[13px] font-medium text-[#52665D]">
            No volunteers assigned yet. Add a volunteer or run auto-assign.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {assignedRecords.map((v, idx) => (
              <button
                key={`${v.display}-${idx}`}
                type="button"
                onClick={() => {
                  if (v.id) navigate(`/organizer/volunteer/${v.id}`);
                }}
                className="flex items-center justify-between py-3.5 text-left cursor-pointer"
              >
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{v.display}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{v.arrival}</p>
                </div>
                <StatusBadge tone={v.status === 'Present' ? 'checked-in' : 'confirmed'}>
                  {v.status === 'Present' ? 'Checked in' : 'Assigned'}
                </StatusBadge>
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              size="md"
              variant="primary"
              onClick={() => navigate(`/organizer/shift/${shift.id}/assign`)}
            >
              Add volunteer
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}
            >
              Find replacement
            </Button>
          </div>
          <Button
            size="md"
            variant="secondary"
            onClick={() => navigate('/organizer/attendance')}
          >
            View attendance
          </Button>
        </div>
      </main>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title="DELETE SHIFT?"
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          Delete <strong>{shift.role}</strong> ({shift.startTime} – {shift.endTime})?
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              deleteShift(shift.id);
              setDeleteSheet(false);
              navigate('/organizer/shifts');
            }}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            Yes, delete shift
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            Cancel
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const AssignVolunteerPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, events, volunteers } = useApp();
  const [query, setQuery] = useState('');

  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  const event = events.find((e) => e.id === shift?.eventId);
  const ageRestricted = event?.ageRestriction === '18+';

  const alreadyOnShift = new Set(
    (shift?.volunteersList ?? []).map((n) => n.toLowerCase())
  );

  const filtered = volunteers.filter(
    (v) =>
      !alreadyOnShift.has(v.shortName.toLowerCase()) &&
      !alreadyOnShift.has(v.name.toLowerCase()) &&
      v.name.toLowerCase().includes(query.toLowerCase())
  );

  const eligible = filtered.filter((v) => {
    const meetsAge = !ageRestricted || v.age >= 18;
    const hasAvail = (v.availabilitySlots?.length ?? 0) > 0;
    return meetsAge && hasAvail;
  });

  const restricted = filtered.filter((v) => {
    const meetsAge = !ageRestricted || v.age >= 18;
    const hasAvail = (v.availabilitySlots?.length ?? 0) > 0;
    return !meetsAge || !hasAvail;
  });

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Assign volunteer" onBack={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          ADD VOLUNTEER
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift?.role}  ·  {shift?.date}  ·  {shift?.startTime} – {shift?.endTime}
          {ageRestricted ? '  ·  18+ only' : ''}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search volunteers"
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          AVAILABLE ({eligible.length})
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {eligible.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}/assign/${encodeURIComponent(v.name)}`)}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {v.preferredRole} · Age {v.age} · {formatAvailabilitySlots(v.availabilitySlots)}
                </p>
              </div>
              <StatusBadge tone={v.preferredRole === shift?.role ? 'checked-in' : 'confirmed'}>
                {v.preferredRole === shift?.role ? 'Best fit' : 'Available'}
              </StatusBadge>
            </button>
          ))}
        </div>

        {restricted.length > 0 && (
          <>
            <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
              UNAVAILABLE / RESTRICTED ({restricted.length})
            </h2>
            <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              {restricted.map((v) => {
                const tooYoung = ageRestricted && v.age < 18;
                const noAvail = (v.availabilitySlots?.length ?? 0) === 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => navigate(`/organizer/volunteer/${v.id}`)}
                    className="flex items-center justify-between py-4 text-left cursor-pointer opacity-80"
                  >
                    <div>
                      <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                      <p className="text-[13px] font-medium text-[#52665D]">
                        {tooYoung
                          ? `Age ${v.age} — event requires 18+`
                          : noAvail
                          ? 'No availability saved — tap to fill in'
                          : formatAvailabilitySlots(v.availabilitySlots)}
                      </p>
                    </div>
                    <StatusBadge tone={tooYoung ? 'error' : 'pending'}>
                      {tooYoung ? 'Under 18' : 'Needs time'}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}`)}>
            Back to shift
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AssignmentReviewPage: React.FC = () => {
  const { id, name = 'Sofia Rusu' } = useParams();
  const navigate = useNavigate();
  const { shifts, events, volunteers, assignVolunteerToShift, showToast } = useApp();
  const decodedName = decodeURIComponent(name);
  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  const event = events.find((e) => e.id === shift?.eventId);
  const vol = volunteers.find(
    (v) =>
      v.name.toLowerCase() === decodedName.toLowerCase() ||
      v.shortName.toLowerCase() === decodedName.toLowerCase()
  );

  const tooYoung = Boolean(event?.ageRestriction === '18+' && vol && vol.age < 18);
  const isFull = shift ? shift.registered >= shift.max : false;

  const handleConfirm = () => {
    if (!shift || tooYoung || isFull) return;
    assignVolunteerToShift(shift.id, decodedName);
    showToast(`${decodedName} assigned to ${shift.role}`);
    navigate(`/organizer/shift/${shift.id}/team`);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Assignment" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[720px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          REVIEW SHIFT
        </h1>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Volunteer</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {decodedName}{vol ? ` · Age ${vol.age}` : ''}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Shift</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {shift.role}  ·  {shift.startTime} – {shift.endTime}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Availability</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {vol ? formatAvailabilitySlots(vol.availabilitySlots) : 'Not set'}
            </p>
          </div>
        </div>

        <h2 className="font-display mt-6 text-[18px] leading-none text-[#52665D]">
          AFTER ASSIGNMENT
        </h2>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {Math.min(shift.max, shift.registered + 1)} registered
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {Math.max(0, shift.min - (shift.registered + 1))} more needed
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

        {tooYoung ? (
          <div className="mt-6 flex items-center gap-3 rounded-[18px] border border-[#FECACA] bg-[#FEF2F2] p-4">
            <Icon name="block" size={22} className="shrink-0 text-[#B42318]" />
            <div>
              <p className="text-[14px] font-bold text-[#B42318]">Age restriction (18+)</p>
              <p className="text-[12px] font-medium text-[#7F1D1D]">
                {decodedName} is {vol?.age} and cannot be assigned to an 18+ event.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex items-center gap-3 rounded-[18px] bg-[#E3F5CE] p-4">
            <Icon name="check_circle" size={22} className="shrink-0 text-[#00543B]" filled />
            <div>
              <p className="text-[14px] font-bold text-[#102D24]">No scheduling conflicts</p>
              <p className="text-[12px] font-medium text-[#52665D]">
                Ready to assign to {shift.role}.
              </p>
            </div>
          </div>
        )}

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={tooYoung || isFull} onClick={handleConfirm}>
            {tooYoung ? 'Blocked (18+ only)' : isFull ? 'Shift is full' : 'Confirm assignment'}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
