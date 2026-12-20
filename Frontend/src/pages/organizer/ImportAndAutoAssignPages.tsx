import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { AvailabilityEditor } from '../../components/ui/Availability';
import { Empty } from '../../components/ui/Empty';
import type { VolunteerRecord } from '../../data/types';
import { api } from '../../lib/api';
import { DAYS, fmtMinutes, type Slot } from '../../lib/format';
import { shiftLine } from '../shared/staff';
import { useApp } from '../../store/AppContext';

interface ImportSummary {
  volunteers: number;
  shifts: number;
  assignments: number;
  to_review: number;
  merge_conflicts: number;
  warnings: string[];
}

const filesForm = (files: File[]) => {
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  return form;
};

export const VolunteersListPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers } = useApp();
  const [filter, setFilter] = useState<'all' | 'available' | 'review'>('all');
  const [query, setQuery] = useState('');

  const upcoming = (v: VolunteerRecord) => v.shifts.filter((s) => !s.ended);
  const filtered = volunteers.filter(
    (v) => v.name.toLowerCase().includes(query.toLowerCase()) && (filter === 'all' || !upcoming(v).length)
  );

  const handleFilter = (next: 'all' | 'available' | 'review') => {
    if (next === 'review') navigate('/organizer/import/review');
    else setFilter(next);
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
              { value: 'available', label: 'No shift' },
              { value: 'review', label: 'Review' },
            ]}
          />
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {filtered.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">Nobody here.</p>}
          {filtered.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => navigate(`/organizer/volunteer/${v.id}`)}
              className="flex items-center justify-between py-3.5 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">
                  {upcoming(v)[0] ? shiftLine(upcoming(v)[0]) : v.availability}
                </p>
              </div>
              <StatusBadge tone={v.needsReview ? 'error' : upcoming(v).length ? 'confirmed' : 'pending'}>
                {v.needsReview ? 'Review' : upcoming(v).length ? 'Assigned' : 'No shift'}
              </StatusBadge>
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
  const { volunteers, act } = useApp();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const v = volunteers.find((item) => item.id === id)!;
  const next = v.shifts.filter((s) => !s.ended);

  const rows = [
    { label: 'Phone', value: v.phone },
    { label: 'Email', value: v.email },
    { label: 'Age', value: v.age },
    { label: 'Availability', value: v.availability },
    { label: 'Current assignment', value: next.map(shiftLine).join(', ') || 'None' },
    { label: 'Hours worked', value: fmtMinutes(v.minutes) },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Volunteer details" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {v.name.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[14px] font-semibold text-[#00543B]">
          {next.length ? `Assigned  ·  ${next[0].role}` : 'No upcoming shift'}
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
          <Button variant="outline" className="mt-2.5" onClick={() => setSlots(v.slots)}>Edit availability</Button>
        </div>
      </main>
      <BottomSheet open={!!slots} onClose={() => setSlots(null)} title="AVAILABILITY">
        <AvailabilityEditor slots={slots ?? []} onChange={setSlots} />
        <Button variant="primary" className="mt-4" onClick={async () => {
          const ok = await act(() => api(`/organizer/volunteers/${v.id}/availability`, { method: 'PUT', body: slots }), 'Availability updated');
          if (ok) setSlots(null);
        }}>
          Save availability
        </Button>
      </BottomSheet>
    </PageTransition>
  );
};

const card =
  'flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2';

export const ImportCsvPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, importFiles, setImportFiles } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Import CSV" onBack={() => navigate('/organizer/volunteers')} />

      <main className={card}>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          IMPORT CSV
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          Upload your files for {activeEvent!.title}. Volunteers and shifts can be in one file or several.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {importFiles.map((f) => (
            <div key={f.name} className="flex items-center gap-3 rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="description" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[#102D24]">{f.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{Math.ceil(f.size / 1024)} KB</p>
              </div>
              <button
                type="button"
                onClick={() => setImportFiles(importFiles.filter((x) => x !== f))}
                className="text-[13px] font-bold text-[#00543B] cursor-pointer"
              >
                Remove
              </button>
            </div>
          ))}
          <label className="flex items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-[#00543B] p-5 text-[14px] font-bold text-[#00543B] cursor-pointer focus-within:border-solid">
            <Icon name="upload_file" size={20} />
            {importFiles.length ? 'Add another file' : 'Choose CSV or Excel files'}
            <input
              type="file"
              multiple
              accept=".csv,.tsv,.xlsx"
              className="sr-only"
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])];
                // Picking the same name again replaces the file.
                setImportFiles([...importFiles.filter((f) => !picked.some((p) => p.name === f.name)), ...picked]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="mt-6 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[14px] font-bold text-[#102D24]">Duplicate sign-ups</p>
          <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
            Matching emails or phones are merged.
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={!importFiles.length} onClick={() => navigate('/organizer/import/preview')}>
            Review import
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ImportPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, importFiles, setImportFiles, act } = useApp();
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!importFiles.length) return;
    let cancelled = false;
    api<ImportSummary>('/organizer/import/preview', { form: filesForm(importFiles) })
      .then((r) => { if (!cancelled) setSummary(r); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [importFiles]);

  if (!importFiles.length) return <Navigate to="/organizer/import" replace />;

  const handleImport = async () => {
    setBusy(true);
    const form = filesForm(importFiles);
    form.append('event_id', activeEvent!.id);
    form.append('consent', 'true');
    const ok = await act(
      () => api('/organizer/import', { form }),
      `${summary!.volunteers} volunteers and ${summary!.shifts} shifts imported`
    );
    setBusy(false);
    if (!ok) return;
    navigate(summary!.to_review ? '/organizer/import/review' : '/organizer/shifts');
    setImportFiles([]);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Import preview" onBack={() => navigate('/organizer/import')} />

      <main className={card}>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          IMPORT RESULTS
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {error || (summary ? `Nothing is saved yet. These go into ${activeEvent!.title}.` : 'Reading your files…')}
        </p>

        {summary && (
          <>
            <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
              {[
                { label: 'Volunteers', value: summary.volunteers },
                { label: 'Shifts', value: summary.shifts },
                { label: 'Assignments', value: summary.assignments },
              ].map((x) => (
                <div key={x.label}>
                  <p className="font-display text-[30px] leading-none text-[#102D24]">{x.value}</p>
                  <p className="mt-1 text-[12px] font-medium text-[#52665D]">{x.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              <div className="flex items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">Availability</p>
                  <p className="text-[13px] font-medium text-[#52665D]">Unclear times to check after the import</p>
                </div>
                <StatusBadge tone={summary.to_review ? 'error' : 'confirmed'}>{summary.to_review} to review</StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">Merged sign-ups</p>
                  <p className="text-[13px] font-medium text-[#52665D]">The same person with different details</p>
                </div>
                <StatusBadge tone="pending">{summary.merge_conflicts} with differences</StatusBadge>
              </div>
            </div>

            {summary.warnings.length > 0 && (
              <details className="mt-5 rounded-[18px] bg-[#F3F8F0] p-4">
                <summary className="text-[14px] font-bold text-[#102D24] cursor-pointer">Notes from the import</summary>
                <ul className="mt-2 flex flex-col gap-1 text-[13px] font-medium text-[#52665D]">
                  {summary.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </details>
            )}

            <label className="mt-5 flex items-start gap-3 text-[13px] font-medium text-[#52665D] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#00543B]"
              />
              <span>The people in these files agreed to share their details for this event.</span>
            </label>
          </>
        )}

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            disabled={!consent || busy || !summary || !(summary.volunteers || summary.shifts)}
            onClick={handleImport}
          >
            {busy ? 'Importing…' : 'Confirm import'}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ReviewAvailabilityPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers } = useApp();
  const [skipped, setSkipped] = useState<string[]>([]);
  const left = volunteers.filter((v) => v.needsReview && !skipped.includes(v.id));

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Review availability" onBack={() => navigate('/organizer/volunteers')} />
      <main className={card}>
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">
            AVAILABILITY
          </h1>
          <span className="text-[14px] font-bold text-[#00543B]">{left.length} left</span>
        </div>
        {left[0] ? (
          <AvailabilityForm key={left[0].id} person={left[0]} onSkip={() => setSkipped([...skipped, left[0].id])} />
        ) : (
          <div className="mt-6 flex flex-col gap-4">
            <Empty icon="check_circle" title={skipped.length ? 'The rest can wait' : 'All times are clear'} />
            <Button variant="primary" onClick={() => navigate('/organizer/volunteers')}>Back to volunteers</Button>
          </div>
        )}
      </main>
    </PageTransition>
  );
};

const AvailabilityForm: React.FC<{ person: VolunteerRecord; onSkip: () => void }> = ({ person, onSkip }) => {
  const { act, showToast } = useApp();
  const [day, setDay] = useState('-1');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (until <= from) return showToast('“Until” must be after “From”');
    setBusy(true);
    await act(
      () => api(`/organizer/volunteers/${person.id}/availability`, {
        method: 'PUT', body: [{ weekday: Number(day), start: from, end: until }],
      }),
      'Availability updated'
    );
    setBusy(false);
  };

  return (
    <form onSubmit={handleSave} className="flex flex-1 flex-col">
      <p className="mt-3 text-[20px] font-bold text-[#102D24]">{person.name}</p>
      <div className="mt-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
          What they wrote
        </p>
        <p className="mt-1 text-[16px] font-bold text-[#102D24]">“{person.availabilityRaw}”</p>
      </div>

      <div className="mt-5 flex flex-col gap-3.5">
        <Select label="Day" value={day} onChange={(e) => setDay(e.target.value)}>
          <option value="-1">Any day</option>
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="From" type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="Until" type="time" required value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2.5 pt-8">
        <Button type="submit" variant="primary" disabled={busy}>Save changes</Button>
        <Button type="button" variant="outline" onClick={onSkip}>Skip for now</Button>
      </div>
    </form>
  );
};

export const AutoAssignPage: React.FC = () => {
  const navigate = useNavigate();

  const { activeEvent } = useApp();

  // What assign_volunteers() in the database does, in its order.
  const rules = [
    { title: 'Full availability', desc: 'Only people who are free for the whole shift.' },
    { title: 'Earliest shifts first', desc: 'Shifts are filled in the order they start.' },
    { title: 'Respect capacity', desc: 'Stops at the maximum, or at the minimum when there is no limit.' },
    { title: 'No overlapping shifts', desc: 'Nobody gets two shifts at the same time.' },
    { title: 'Share the work', desc: 'People with fewer shifts are picked first.' },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Auto-assign" onBack={() => navigate('/organizer/shifts')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          AUTO-ASSIGN
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">{activeEvent!.title}</p>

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
  const { activeEvent, act } = useApp();
  const ev = activeEvent!;
  const [plan, setPlan] = useState<{ shift_id: string }[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<{ assigned: { shift_id: string }[] }>('/organizer/assign', { body: { event: ev.title, dry_run: true } })
      .then((r) => { if (!cancelled) setPlan(r.assigned); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [ev.title]);

  const after = ev.shifts.map((s) => ({
    ...s, registered: s.registered + (plan ?? []).filter((a) => a.shift_id === s.id).length,
  }));
  const short = after.filter((s) => s.registered < s.min);

  const handleConfirm = async () => {
    setBusy(true);
    const ok = await act(() => api('/organizer/assign', { body: { event: ev.title } }), 'Volunteers assigned and notified');
    setBusy(false);
    if (ok) navigate('/organizer/shifts');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Assignment preview" onBack={() => navigate('/organizer/auto-assign')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          REVIEW PLAN
        </h1>

        {!plan && <p className="mt-4 text-[14px] font-medium text-[#52665D]">{error || 'Working out the plan…'}</p>}
        {plan && (
          <>
            <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
              {[
                { label: 'New assignments', value: plan.length },
                { label: 'Shifts', value: after.length },
                { label: 'Covered', value: after.length - short.length },
              ].map((x) => (
                <div key={x.label}>
                  <p className="font-display text-[30px] leading-none text-[#102D24]">{x.value}</p>
                  <p className="mt-1 text-[12px] font-medium text-[#52665D]">{x.label}</p>
                </div>
              ))}
            </div>

            {short.length > 0 && (
              <>
                <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
                  STILL BELOW MINIMUM
                </h2>
                <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
                  {short.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => navigate(`/organizer/shift/${s.id}`)}
                      className="flex items-center justify-between py-4 text-left cursor-pointer"
                    >
                      <div>
                        <p className="text-[15px] font-bold text-[#102D24]">{s.role}</p>
                        <p className="text-[13px] font-medium text-[#52665D]">
                          {s.date}, {s.startTime} – {s.endTime}  ·  {s.registered} of {s.min}
                        </p>
                      </div>
                      <StatusBadge tone="error">Need {s.min - s.registered}</StatusBadge>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            Everyone who gets a shift is notified.
          </p>
          <Button
            variant="primary"
            disabled={!plan?.length || busy}
            onClick={handleConfirm}
          >
            {plan?.length === 0 ? 'Nobody else fits' : 'Confirm assignments'}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
