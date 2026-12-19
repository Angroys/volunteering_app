import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { AVAILABILITY_REVIEWS } from '../../data/mockData';
import { useApp } from '../../store/AppContext';

export const VolunteersListPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers } = useApp();
  const [filter, setFilter] = useState<'all' | 'available' | 'review'>('all');
  const [query, setQuery] = useState('');

  const filtered = volunteers.filter((v) =>
    v.name.toLowerCase().includes(query.toLowerCase())
  );

  const handleFilter = (next: 'all' | 'available' | 'review') => {
    setFilter(next);
    if (next === 'available') navigate('/organizer/shift/s1/assign');
    if (next === 'review') navigate('/organizer/import/review');
  };

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <span className="text-[14px] font-bold tracking-[-0.02em] text-[#102D24]">
            Organizer
          </span>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[980px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          VOLUNTEERS
        </h1>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name"
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-3">
          <SegmentedControl
            layoutId="org-volunteers-filter"
            value={filter}
            onChange={handleFilter}
            activeColor="white"
            options={[
              { value: 'all', label: 'All' },
              { value: 'available', label: 'Available' },
              { value: 'review', label: 'Review' },
            ]}
          />
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {filtered.slice(0, 6).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => navigate(`/organizer/volunteer/${v.id}`)}
              className="flex items-center justify-between py-3.5 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">
                  {v.role}  ·  08:00 – 12:00
                </p>
              </div>
              <StatusBadge tone="confirmed">Assigned</StatusBadge>
            </button>
          ))}
        </div>

        <div className="mt-5">
          <Button variant="primary" onClick={() => navigate('/organizer/import')}>
            Import CSV
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const VolunteerDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { volunteers } = useApp();
  const v = volunteers.find((item) => item.id === id) ?? volunteers[0];

  const rows = [
    { label: 'Phone', value: v.phone },
    { label: 'Email', value: v.email },
    { label: 'Age', value: String(v.age) },
    { label: 'Availability', value: v.availability },
    { label: 'Preferred role', value: v.preferredRole },
    { label: 'Current assignment', value: v.assignedShift ?? 'Sat, 19 Dec  ·  08:00 – 12:00' },
    { label: 'Hours worked', value: v.hoursWorked },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Volunteer details" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {v.name.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[14px] font-semibold text-[#00543B]">
          Assigned  ·  {v.role}
        </p>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-4 py-3.5">
              <span className="text-[13px] font-medium text-[#52665D]">{r.label}</span>
              <span className="text-right text-[14px] font-bold text-[#102D24]">{r.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/shifts')}>
            Assign to shift
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ImportCsvPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Import CSV" onBack={() => navigate('/organizer/volunteers')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          IMPORT CSV
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          Upload your files for Valea Morilor cleanup.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {[
            { label: 'VOLUNTEERS', file: 'voluntari.csv', meta: '150 entries' },
            { label: 'SHIFTS', file: 'ture.csv', meta: '14 shifts' },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate('/organizer/import/preview')}
              className="flex items-center justify-between rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name="description" size={20} />
                </div>
                <div>
                  <p className="text-[11px] font-bold tracking-wide text-[#52665D]">
                    {item.label}
                  </p>
                  <p className="text-[15px] font-bold text-[#102D24]">{item.file}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{item.meta}</p>
                </div>
              </div>
              <span className="text-[13px] font-bold text-[#00543B]">Change</span>
            </button>
          ))}
        </div>

        <div className="mt-6 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[14px] font-bold text-[#102D24]">Duplicate sign-ups</p>
          <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
            Matching emails or phones are merged.
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/import/preview')}>
            Review import
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ImportPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Import preview" onBack={() => navigate('/organizer/import')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          IMPORT RESULTS
        </h1>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">150</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Rows read</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#00543B]">137</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Unique</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">13</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Merged</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="flex items-center justify-between py-4">
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">Shifts</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                Start, end, role and capacity
              </p>
            </div>
            <span className="text-[13px] font-bold text-[#00543B]">14 loaded</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/organizer/import/review')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">Availability</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                Check unclear time ranges
              </p>
            </div>
            <div className="flex items-center gap-1">
              <StatusBadge tone="error">4 to review</StatusBadge>
              <Icon name="chevron_right" size={18} className="text-[#102D24]" />
            </div>
          </button>
        </div>

        <div className="mt-5 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
            Merged sign-up
          </p>
          <p className="mt-1 text-[15px] font-bold text-[#102D24]">Ana Moraru</p>
          <p className="text-[13px] font-medium text-[#52665D]">
            2 entries matched by email. Saturday 08:00 – 16:00 · Logistics
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast('137 volunteers & 14 shifts imported');
              navigate('/organizer/shifts');
            }}
          >
            Confirm import
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ReviewAvailabilityPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const [idx, setIdx] = useState(0);
  const current = AVAILABILITY_REVIEWS[idx % AVAILABILITY_REVIEWS.length];
  const [day, setDay] = useState(current.defaultDay);
  const [from, setFrom] = useState(current.defaultFrom);
  const [until, setUntil] = useState(current.defaultUntil);

  const nextOrBack = (msg: string) => {
    showToast(msg);
    if (idx < AVAILABILITY_REVIEWS.length - 1) {
      const next = AVAILABILITY_REVIEWS[idx + 1];
      setIdx(idx + 1);
      setDay(next.defaultDay);
      setFrom(next.defaultFrom);
      setUntil(next.defaultUntil);
    } else {
      navigate('/organizer/import/preview');
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Review availability" onBack={() => navigate('/organizer/import/preview')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">
            AVAILABILITY
          </h1>
          <span className="text-[14px] font-bold text-[#00543B]">
            {idx + 1} of {AVAILABILITY_REVIEWS.length}
          </span>
        </div>

        <p className="mt-3 text-[20px] font-bold text-[#102D24]">{current.name}</p>

        <div className="mt-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
            Original CSV entry
          </p>
          <p className="mt-1 text-[16px] font-bold text-[#102D24]">“{current.raw}”</p>
          <p className="mt-1 text-[13px] font-medium text-[#B91C1C]">
            {current.note} — confirm before assigning a shift.
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <Input label="Day" value={day} onChange={(e) => setDay(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="From" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input label="Until" value={until} onChange={(e) => setUntil(e.target.value)} />
          </div>
        </div>

        <p className="mt-5 text-[12px] font-medium text-[#52665D]">
          Other entries: sâmbătă 8-12 → Sat, 08:00 – 12:00
        </p>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          <Button variant="primary" onClick={() => nextOrBack('Availability updated')}>
            Save changes
          </Button>
          <Button variant="outline" onClick={() => nextOrBack('Skipped for now')}>
            Skip for now
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AutoAssignPage: React.FC = () => {
  const navigate = useNavigate();

  const rules = [
    { title: 'Full availability', desc: 'Only assign people who can stay throughout.' },
    { title: 'Minimum coverage first', desc: 'Fill gaps before adding extra volunteers.' },
    { title: 'Respect capacity', desc: 'Stop when the shift reaches its limit.' },
    { title: 'No overlapping shifts', desc: 'Keep simultaneous assignments separate.' },
    { title: 'Preferred roles', desc: 'Prioritize volunteers’ first choices.' },
    { title: 'Consecutive shifts', desc: 'Ask before extending a shift.' },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Auto-assign" onBack={() => navigate('/organizer/shifts')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          AUTO-ASSIGN
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">Valea Morilor cleanup</p>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          ASSIGNMENT RULES
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rules.map((r) => (
            <div key={r.title} className="flex items-start gap-3 py-3.5">
              <Icon name="check_circle" size={20} className="mt-0.5 shrink-0 text-[#00543B]" filled />
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{r.title}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{r.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/auto-assign/preview')}>
            Preview assignments
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AssignmentPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Assignment preview" onBack={() => navigate('/organizer/auto-assign')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          REVIEW PLAN
        </h1>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">14</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Shifts</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#00543B]">12</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Covered</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">0</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Conflicts</p>
          </div>
        </div>

        <p className="mt-4 text-[14px] font-semibold text-[#102D24]">
          2 shifts below minimum
        </p>
        <p className="text-[13px] font-medium text-[#52665D]">
          You can fill the remaining spots manually.
        </p>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          NEEDS ATTENTION
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <button
            type="button"
            onClick={() => navigate('/organizer/shift/s1')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">Logistics</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                Sat, 08:00 – 12:00  ·  7 / 15
              </p>
            </div>
            <StatusBadge tone="error">Need 3</StatusBadge>
          </button>
          <button
            type="button"
            onClick={() => navigate('/organizer/shifts')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">Dismantling</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                Sun, 20:00 – 23:00  ·  5 / 10
              </p>
            </div>
            <StatusBadge tone="error">Need 1</StatusBadge>
          </button>
        </div>

        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            Only confirmed assignments are published.
          </p>
          <Button
            variant="primary"
            onClick={() => {
              showToast('Auto-assignments confirmed!');
              navigate('/organizer/shifts');
            }}
          >
            Confirm assignments
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
