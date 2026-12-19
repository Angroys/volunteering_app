import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CANDIDATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';

export const ShiftsPage: React.FC = () => {
  const navigate = useNavigate();
  const { shifts } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Shifts" onBack={() => navigate('/organizer/event/valea-morilor')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[980px] md:w-full md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">SHIFTS</h1>
          <span className="text-[14px] font-semibold text-[#52665D]">Sat, 19 Dec</span>
        </div>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">Valea Morilor cleanup</p>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:border-none">
          {shifts.map((s) => {
            const need = s.min - s.registered;
            const badge =
              s.registered >= s.max
                ? { text: 'Full', tone: 'restricted' as const }
                : need > 0
                ? { text: `Need ${need}`, tone: 'error' as const }
                : { text: 'Covered', tone: 'confirmed' as const };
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
                  <span>{s.startTime} – {s.endTime}</span>
                  <span className="font-semibold text-[#102D24]">
                    {s.registered} / {s.max}  ·  Min {s.min}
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
  const { shifts, updateShift, addShift, showToast } = useApp();
  const isNew = id === 'new';
  const existing = shifts.find((s) => s.id === id) ?? shifts[0];

  const [role, setRole] = useState(isNew ? 'Support' : existing.role);
  const [startDate, setStartDate] = useState(existing.startDate);
  const [endDate, setEndDate] = useState(existing.endDate);
  const [startTime, setStartTime] = useState(isNew ? '10:00' : existing.startTime);
  const [endTime, setEndTime] = useState(isNew ? '14:00' : existing.endTime);
  const [min, setMin] = useState(String(existing.min));
  const [max, setMax] = useState(String(existing.max));
  const [task, setTask] = useState(existing.task);
  const [coordinator, setCoordinator] = useState(existing.coordinator);
  const [allowSplit, setAllowSplit] = useState(existing.allowSplit);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isNew) {
      addShift({
        eventId: 'valea-morilor',
        role,
        date: 'Sat, 19 Dec',
        startDate,
        endDate,
        startTime,
        endTime,
        registered: 0,
        min: Number(min) || 6,
        max: Number(max) || 10,
        coordinator,
        task,
        allowSplit,
        volunteersList: [],
      });
      showToast('New shift added');
      navigate('/organizer/shifts');
    } else {
      updateShift({
        ...existing,
        role,
        startDate,
        endDate,
        startTime,
        endTime,
        min: Number(min) || existing.min,
        max: Number(max) || existing.max,
        task,
        coordinator,
        allowSplit,
      });
      showToast('Shift settings saved');
      navigate(`/organizer/shift/${existing.id}`);
    }
  };

  return (
    <PageTransition className="pb-10">
      <TopBar title="Shift settings" />

      <form onSubmit={handleSave} className="flex flex-col gap-3.5 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[32px] leading-none text-[#102D24]">
          SHIFT DETAILS
        </h1>
        <Input label="Role" value={role} onChange={(e) => setRole(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="End date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label="End time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Minimum" type="number" value={min} onChange={(e) => setMin(e.target.value)} />
          <Input label="Maximum" type="number" value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <Input label="Your team’s task" value={task} onChange={(e) => setTask(e.target.value)} />
        <button
          type="button"
          onClick={() => navigate('/organizer/coordinators')}
          className="text-left cursor-pointer"
        >
          <span className="mb-1.5 block text-[13px] font-semibold text-[#102D24]">
            Coordinator
          </span>
          <div className="flex h-[52px] items-center justify-between rounded-[16px] border border-[#CDDCCF] px-4">
            <span className="text-[15px] font-medium text-[#102D24]">{coordinator}</span>
            <Icon name="chevron_right" size={20} className="text-[#52665D]" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3.5">
          <span className="text-[14px] font-bold text-[#102D24]">Allow split shifts</span>
          <Toggle checked={allowSplit} onChange={setAllowSplit} label="Allow split shifts" />
        </div>

        <Button type="submit" variant="primary" className="mt-3">
          Save shift
        </Button>
      </form>
    </PageTransition>
  );
};

export const ShiftOverviewPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts } = useApp();
  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  const need = Math.max(0, shift.min - shift.registered);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar
        title="Shift overview"
        onBack={() => navigate('/organizer/shifts')}
        right={
          <button
            type="button"
            onClick={() => navigate(`/organizer/shift/${shift.id}/settings`)}
            className="text-[14px] font-bold text-[#00543B] cursor-pointer"
          >
            Edit
          </button>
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

        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {[
            { name: 'Ana M.', time: '08:00', status: 'Assigned' },
            { name: 'Victor C.', time: '07:58', status: 'Assigned' },
            { name: 'Elena R.', time: '08:12', status: 'Assigned' },
          ].map((v) => (
            <button
              key={v.name}
              type="button"
              onClick={() => navigate('/organizer/volunteer/ana')}
              className="flex items-center justify-between py-3.5 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{v.time}</p>
              </div>
              <StatusBadge tone="confirmed">{v.status}</StatusBadge>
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
    </PageTransition>
  );
};

export const AssignVolunteerPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const available = INITIAL_CANDIDATES.filter(
    (c) => c.status === 'Available' && c.name.toLowerCase().includes(query.toLowerCase())
  );
  const unavailable = INITIAL_CANDIDATES.filter((c) => c.status === 'Unavailable');

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Assign volunteer" onBack={() => navigate(`/organizer/shift/${id ?? 's1'}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          ADD VOLUNTEER
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Logistics  ·  Sat, 19 Dec  ·  08:00 – 12:00
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search volunteers"
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          AVAILABLE
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {available.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/organizer/shift/${id ?? 's1'}/assign/${encodeURIComponent(c.name)}`)}
              className="flex items-center justify-between py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{c.info}</p>
              </div>
              <StatusBadge tone={c.tag === 'Best fit' ? 'checked-in' : 'confirmed'}>
                {c.tag}
              </StatusBadge>
            </button>
          ))}
        </div>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          UNAVAILABLE
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] opacity-75">
          {unavailable.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-4">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{c.info}</p>
              </div>
              <StatusBadge tone={c.tag === 'Overlap' ? 'error' : 'checked-out'}>
                {c.tag}
              </StatusBadge>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate(`/organizer/shift/${id ?? 's1'}`)}>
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
  const { shifts, assignVolunteerToShift, showToast } = useApp();
  const decodedName = decodeURIComponent(name);
  const shift = shifts.find((s) => s.id === id) ?? shifts[0];

  const handleConfirm = () => {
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
            <p className="text-[16px] font-bold text-[#102D24]">{decodedName}</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Shift</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {shift.role}  ·  {shift.startTime} – {shift.endTime}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Availability</p>
            <p className="text-[16px] font-bold text-[#102D24]">Saturday  ·  08:00 – 16:00</p>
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

        <div className="mt-6 flex items-center gap-3 rounded-[18px] bg-[#E3F5CE] p-4">
          <Icon name="check_circle" size={22} className="shrink-0 text-[#00543B]" filled />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">No scheduling conflicts</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              The full shift fits her availability.
            </p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={handleConfirm}>
            Confirm assignment
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
