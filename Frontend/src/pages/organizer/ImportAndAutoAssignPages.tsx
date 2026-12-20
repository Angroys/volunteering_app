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
import { removeUploads, MAX_FILE, postFiles } from '../../lib/uploads';
import { DAYS, fmtMinutes, type Slot } from '../../lib/format';
import { shiftLine } from '../shared/staff';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

interface ImportColumn { field: string; index: number; header: string; samples: string[]; guessed: boolean }
interface ImportDetails {
  files: { name: string; sheets: { title: string; columns: ImportColumn[]; ignored: { index: number; header: string }[] }[] }[];
  first_shifts: { room: string | null; task: string | null; day: string | null; start: string | null; end: string | null }[];
}

interface ImportSummary extends Partial<ImportDetails> {
  volunteers: number;
  shifts: number;
  assignments: number;
  to_review: number;
  merge_conflicts: number;
  /** Translated first, then filled with the args. */
  notes: { file: string | null; text: string; args: (string | number)[] }[];
  /** Sign-up links queued for people with an email and no account. */
  invited?: number;
  mail_ready?: boolean;
}

export const VolunteersListPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers, matches, act } = useApp();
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
        title={tr('VOLUNTEERS')}
        right={
          <span className="text-[14px] font-bold tracking-[-0.02em] text-[#102D24]">
            {tr('Organizer')}
          </span>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[980px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display max-md:hidden text-[34px] leading-none text-[#102D24]">
          {tr('VOLUNTEERS')}
        </h1>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('Search by name')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-3">
          <SegmentedControl
            layoutId="org-volunteers-filter"
            value={filter}
            onChange={handleFilter}
            activeColor="white"
            options={[
              { value: 'all', label: tr('All') },
              { value: 'available', label: tr('No shift') },
              { value: 'review', label: tr('Review') },
            ]}
          />
        </div>

        {matches.map((m) => (
          <div key={m.imported + m.account} className="mt-4 rounded-[20px] bg-[#E3F5CE] p-4">
            <p className="text-[14px] font-bold text-[#102D24]">{tr('{0} signed up with the email of {1} from your import', m.account_name, m.imported_name)}</p>
            <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{m.email}  ·  {tr('Link them only if you know it’s the same person.')}</p>
            <Button size="sm" variant="primary" fullWidth={false} className="mt-3"
              onClick={() => act(() => api('/organizer/matches', { body: { imported: m.imported, account: m.account } }), tr('Linked'))}>
              {tr('Same person, link')}
            </Button>
          </div>
        ))}

        {volunteers.length === 0 ? (
          <div className="mt-4">
            <Empty icon="groups" title={tr('No volunteers yet')}>{tr('People appear here when they ask to join your events or you import them.')}</Empty>
          </div>
        ) : (
        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {filtered.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody here.')}</p>}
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
                {v.needsReview ? tr('Review') : upcoming(v).length ? tr('Assigned') : tr('No shift')}
              </StatusBadge>
            </button>
          ))}
        </div>
        )}

        <div className="mt-5">
          <Button variant="primary" onClick={() => navigate('/organizer/import')}>
            {tr('Import CSV')}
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
    { label: tr('Phone'), value: v.phone },
    { label: tr('Email'), value: v.email },
    { label: tr('Age'), value: v.age },
    { label: tr('Availability'), value: v.availability },
    { label: tr('Current assignment'), value: next.map(shiftLine).join(', ') || tr('None') },
    { label: tr('Hours worked'), value: fmtMinutes(v.minutes) },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Volunteer details')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display break-words text-[36px] leading-none text-[#102D24]">
          {v.name.toUpperCase()}
        </h1>
        <p className="mt-1.5 text-[14px] font-semibold text-[#00543B]">
          {next.length ? tr('Assigned · {0}', next[0].role) : tr('No upcoming shift')}
        </p>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-4 py-3.5">
              <span className="text-[13px] font-medium text-[#52665D]">{r.label}</span>
              <span className="min-w-0 break-words text-right text-[14px] font-bold text-[#102D24]">{r.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/shifts')}>
            {tr('Assign to shift')}
          </Button>
          <Button variant="outline" className="mt-2.5" onClick={() => setSlots(v.slots)}>{tr('Edit availability')}</Button>
        </div>
      </main>
      <BottomSheet open={!!slots} onClose={() => setSlots(null)} title={tr('AVAILABILITY')}>
        <AvailabilityEditor slots={slots ?? []} onChange={setSlots} />
        <Button variant="primary" className="mt-4" onClick={async () => {
          const ok = await act(() => api(`/organizer/volunteers/${v.id}/availability`, { method: 'PUT', body: slots }), tr('Availability updated'));
          if (ok) setSlots(null);
        }}>
          {tr('Save availability')}
        </Button>
      </BottomSheet>
    </PageTransition>
  );
};

const card =
  'flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2';

export const ImportCsvPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, importFiles, setImportFiles, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Import CSV')} onBack={() => navigate('/organizer/volunteers')} />

      <main className={card}>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('IMPORT CSV')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {tr('Upload your files for {0}. Volunteers and shifts can be in one file or several.', activeEvent!.title)}
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {importFiles.map((f) => (
            <div key={f.name} className="flex items-center gap-3 rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="description" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[#102D24]">{f.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{tr('{0} KB', Math.ceil(f.size / 1024))}</p>
              </div>
              <button
                type="button"
                onClick={() => { removeUploads([f]); setImportFiles(importFiles.filter((x) => x !== f)); }}
                className="-my-2.5 py-2.5 text-[13px] font-bold text-[#00543B] cursor-pointer"
              >
                {tr('Remove')}
              </button>
            </div>
          ))}
          <label className="flex items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-[#00543B] p-5 text-[14px] font-bold text-[#00543B] cursor-pointer focus-within:border-solid">
            <Icon name="upload_file" size={20} />
            {importFiles.length ? tr('Add another file') : tr('Choose CSV or Excel files')}
            <input
              type="file"
              multiple
              accept=".csv,.tsv,.xlsx"
              className="sr-only"
              onChange={(e) => {
                const all = [...(e.target.files ?? [])];
                const tooBig = all.find((f) => f.size > MAX_FILE);
                if (tooBig) showToast(tr('{0} is larger than 20 MB', tooBig.name), true);
                const picked = all.filter((f) => f.size <= MAX_FILE);
                // Picking the same name again replaces the file.
                const replaced = importFiles.filter((f) => picked.some((p) => p.name === f.name));
                removeUploads(replaced);
                setImportFiles([...importFiles.filter((f) => !replaced.includes(f)), ...picked]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="mt-6 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[14px] font-bold text-[#102D24]">{tr('Duplicate sign-ups')}</p>
          <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
            {tr('Matching emails or phones are merged.')}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={!importFiles.length} onClick={() => navigate('/organizer/import/preview')}>
            {tr('Review import')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

const FIELDS: Record<string, string> = {
  name: 'Full name', first_name: 'First name', last_name: 'Last name', phone: 'Phone', email: 'Email', age: 'Age',
  availability: 'Availability', room: 'Room', task: 'Task', description: 'Description', date: 'Date', time_range: 'Time',
  start_time: 'Start time', end_time: 'End time', headcount: 'Number of people', coordinator: 'Coordinator',
};

/** A column without a name goes by its letter, as in Excel. */
const columnName = ({ header, index }: { header: string; index: number }) => {
  if (header.trim()) return header;
  let letters = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return tr('Column {0}', letters);
};

const ImportDetailsView: React.FC<ImportDetails> = ({ files, first_shifts }) => (
  <>
    {first_shifts.length > 0 && (
      <section className="mt-6">
        <h2 className="font-display mb-2 text-[17px] leading-none text-[#52665D]">{tr('FIRST SHIFTS')}</h2>
        <ul className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {first_shifts.map((s, i) => (
            <li key={i} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p className="text-[15px] font-bold text-[#102D24]">{s.task || tr('No task')}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{s.room || tr('No room')}</p>
              </div>
              <p className="shrink-0 text-right text-[13px] font-bold text-[#102D24]">
                {s.day && <span className="block font-medium text-[#52665D]">{s.day}</span>}
                {s.start ? `${s.start} – ${s.end ?? '…'}` : tr('Time not set')}
              </p>
            </li>
          ))}
        </ul>
      </section>
    )}

    <section className="mt-6">
      <h2 className="font-display mb-2 text-[17px] leading-none text-[#52665D]">{tr('COLUMNS')}</h2>
      <div className="flex flex-col gap-3">
        {files.map((f) => (
          <div key={f.name} className="rounded-[18px] bg-[#F3F8F0] p-4">
            <p className="break-words text-[14px] font-bold text-[#102D24]">{f.name}</p>
            {f.sheets.map((sheet) => (
              <div key={sheet.title} className="mt-2">
                {sheet.title && <p className="break-words text-[13px] font-bold text-[#00543B]">{tr('Sheet “{0}”', sheet.title)}</p>}
                {!sheet.columns.length && <p className="text-[13px] font-medium text-[#52665D]">{tr('No columns recognised')}</p>}
                <ul className="flex flex-col divide-y divide-[#DDE8DF]">
                  {sheet.columns.map((c) => (
                    <li key={c.field} className="py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-[13px] font-medium text-[#102D24]">
                          <b>{tr(FIELDS[c.field] ?? c.field)}</b> ← {columnName(c)}
                        </p>
                        {c.guessed && <StatusBadge tone="error" className="shrink-0">{tr('Guessed')}</StatusBadge>}
                      </div>
                      <p className="mt-0.5 break-words text-[13px] font-medium text-[#52665D]">
                        {c.samples.length ? c.samples.join(' · ') : tr('Empty column')}
                      </p>
                    </li>
                  ))}
                </ul>
                {sheet.ignored.length > 0 && (
                  <p className="mt-1 break-words text-[13px] font-medium text-[#52665D]">
                    <b>{tr('Not used')}:</b> {sheet.ignored.map(columnName).join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  </>
);

export const ImportPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, importFiles, setImportFiles, act, showToast } = useApp();
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!importFiles.length) return;
    let cancelled = false;
    postFiles<ImportSummary>('/organizer/import/preview', importFiles)
      .then((r) => { if (!cancelled) setSummary(r); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [importFiles]);

  if (!importFiles.length) return <Navigate to="/organizer/import" replace />;

  const handleImport = async () => {
    setBusy(true);
    let invited = 0;
    const ok = await act(async () => {
      const fields = { event_id: activeEvent!.id, consent: 'true' };
      invited = (await postFiles<ImportSummary>('/organizer/import', importFiles, fields)).invited ?? 0;
    });
    setBusy(false);
    if (!ok) return;
    const done = tr('{0} [volunteer|volunteers] and {1} [shift|shifts] imported', summary!.volunteers, summary!.shifts);
    showToast(invited && summary!.mail_ready ? `${done}. ${tr('Sign-up links on their way: {0}', invited)}` : done);
    navigate(summary!.to_review ? '/organizer/import/review' : '/organizer/shifts');
    setImportFiles([]);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Import preview')} onBack={() => navigate('/organizer/import')} />

      <main className={card}>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('IMPORT RESULTS')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {error ? tr(error) : (summary ? tr('Nothing is saved yet. These go into {0}.', activeEvent!.title) : tr('Reading your files…'))}
        </p>

        {summary && (
          <>
            <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
              {[
                { label: tr('Volunteers'), value: summary.volunteers },
                { label: tr('Shifts'), value: summary.shifts },
                { label: tr('Assignments'), value: summary.assignments },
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
                  <p className="text-[15px] font-bold text-[#102D24]">{tr('Availability')}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{tr('Unclear times to check after the import')}</p>
                </div>
                <StatusBadge tone={summary.to_review ? 'error' : 'confirmed'}>{tr('{0} to review', summary.to_review)}</StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">{tr('Merged sign-ups')}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{tr('The same person with different details')}</p>
                </div>
                <StatusBadge tone="pending">{tr('{0} with differences', summary.merge_conflicts)}</StatusBadge>
              </div>
            </div>

            {summary.volunteers > 0 && (
              <p className="mt-5 rounded-[18px] bg-[#E3F5CE] p-4 text-[13px] font-semibold text-[#102D24]">
                {summary.mail_ready
                  ? tr('People with an email and no account get a link to create one.')
                  : tr('Email isn’t set up on the server yet, so sign-up links wait until it is. Links older than 7 days are not sent.')}
              </p>
            )}

            {summary.files && summary.first_shifts && (
              <ImportDetailsView files={summary.files} first_shifts={summary.first_shifts} />
            )}

            {summary.notes.length > 0 && (
              <details className="mt-5 rounded-[18px] bg-[#F3F8F0] p-4">
                <summary className="text-[14px] font-bold text-[#102D24] cursor-pointer">{tr('Notes from the import')}</summary>
                <ul className="mt-2 flex flex-col gap-1 text-[13px] font-medium text-[#52665D]">
                  {summary.notes.map((n, i) => (
                    <li key={i} className="break-words">{n.file && <b>{n.file}: </b>}{tr(n.text, ...n.args)}</li>
                  ))}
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
              <span>{tr('The people in these files agreed to share their details for this event.')}</span>
            </label>
          </>
        )}

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            disabled={!consent || busy || !summary || !(summary.volunteers || summary.shifts)}
            onClick={handleImport}
          >
            {busy ? tr('Importing…') : tr('Confirm import')}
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
      <TopBar title={tr('Review availability')} onBack={() => navigate('/organizer/volunteers')} />
      <main className={card}>
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">
            {tr('AVAILABILITY')}
          </h1>
          <span className="text-[14px] font-bold text-[#00543B]">{tr('{0} left', left.length)}</span>
        </div>
        {left[0] ? (
          <AvailabilityForm key={left[0].id} person={left[0]} onSkip={() => setSkipped([...skipped, left[0].id])} />
        ) : (
          <div className="mt-6 flex flex-col gap-4">
            <Empty icon="check_circle" title={skipped.length ? tr('The rest can wait') : tr('All times are clear')} />
            <Button variant="primary" onClick={() => navigate('/organizer/volunteers')}>{tr('Back to volunteers')}</Button>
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
    if (until <= from) return showToast(tr('“Until” must be after “From”'), true);
    setBusy(true);
    await act(
      () => api(`/organizer/volunteers/${person.id}/availability`, {
        method: 'PUT', body: [{ weekday: Number(day), start: from, end: until }],
      }),
      tr('Availability updated')
    );
    setBusy(false);
  };

  return (
    <form onSubmit={handleSave} className="flex flex-1 flex-col">
      <p className="mt-3 text-[20px] font-bold text-[#102D24]">{person.name}</p>
      <div className="mt-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
          {tr('What they wrote')}
        </p>
        <p className="mt-1 text-[16px] font-bold text-[#102D24]">“{person.availabilityRaw}”</p>
      </div>

      <div className="mt-5 flex flex-col gap-3.5">
        <Select label={tr('Day')} value={day} onChange={(e) => setDay(e.target.value)}>
          <option value="-1">{tr('Any day')}</option>
          {DAYS.map((d, i) => <option key={d} value={i}>{tr(d)}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label={tr('From')} type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label={tr('Until')} type="time" required value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2.5 pt-8">
        <Button type="submit" variant="primary" disabled={busy}>{tr('Save changes')}</Button>
        <Button type="button" variant="outline" onClick={onSkip}>{tr('Skip for now')}</Button>
      </div>
    </form>
  );
};

export const AutoAssignPage: React.FC = () => {
  const navigate = useNavigate();

  const { activeEvent } = useApp();

  // What assign_volunteers() in the database does, in its order.
  const rules = [
    { title: tr('Full availability'), desc: tr('Only people who are free for the whole shift.') },
    { title: tr('Earliest shifts first'), desc: tr('Shifts are filled in the order they start. Started ones are skipped.') },
    { title: tr('Respect capacity'), desc: tr('Stops at the maximum, or at the minimum when there is no limit.') },
    { title: tr('No overlapping shifts'), desc: tr('Nobody gets two shifts at the same time.') },
    { title: tr('Share the work'), desc: tr('People with fewer shifts are picked first.') },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Auto-assign')} onBack={() => navigate('/organizer/shifts')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('AUTO-ASSIGN')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">{activeEvent!.title}</p>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {tr('ASSIGNMENT RULES')}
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
            {tr('Preview assignments')}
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
  const [plan, setPlan] = useState<{ shift_id: string; volunteer_id: string; name: string }[] | null>(null);
  const [noTimes, setNoTimes] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    api<{ assigned: NonNullable<typeof plan>; no_times: number }>('/organizer/assign', { body: { event: ev.title, dry_run: true } })
      .then((r) => { if (!cancelled) { setPlan(r.assigned); setNoTimes(r.no_times); } })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [ev.title, round]);

  const after = ev.shifts.map((s) => ({
    ...s, registered: s.registered + (plan ?? []).filter((a) => a.shift_id === s.id).length,
  }));
  const filled = after.map((s) => ({ ...s, people: (plan ?? []).filter((a) => a.shift_id === s.id) })).filter((s) => s.people.length);
  // Shifts that have started are not filled any more.
  const short = after.filter((s) => s.registered < s.min && (!s.startsAt || new Date(s.startsAt) > new Date()));

  const handleConfirm = async () => {
    setBusy(true);
    const ok = await act(() => api('/organizer/assign', { body: { event: ev.title, expected: plan!.map((a) => [a.shift_id, a.volunteer_id]) } }), tr('Volunteers assigned and notified'));
    setBusy(false);
    if (ok) navigate('/organizer/shifts');
    else setRound((n) => n + 1);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Assignment preview')} onBack={() => navigate('/organizer/auto-assign')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('REVIEW PLAN')}
        </h1>

        {!plan && <p className="mt-4 text-[14px] font-medium text-[#52665D]">{error ? tr(error) : tr('Working out the plan…')}</p>}
        {plan && (
          <>
            <div className="mt-5 grid grid-cols-[1fr_1fr_auto] gap-3 rounded-[22px] bg-[#F3F8F0] p-4 md:grid-cols-3">
              {[
                { label: tr('New assignments'), value: plan.length },
                { label: tr('Shifts'), value: after.length },
                { label: tr('Covered'), value: after.filter((s) => s.registered >= s.min).length },
              ].map((x) => (
                <div key={x.label}>
                  <p className="font-display text-[30px] leading-none text-[#102D24]">{x.value}</p>
                  <p className="mt-1 text-[12px] font-medium text-[#52665D]">{x.label}</p>
                </div>
              ))}
            </div>

            {noTimes > 0 && (
              <p className="mt-3 text-[13px] font-medium text-[#52665D]">{tr('Skipped, no available times set: {0}', noTimes)}</p>
            )}

            {filled.length > 0 && (
              <>
                <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
                  {tr('WHO GOES WHERE')}
                </h2>
                <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
                  {filled.map((s) => (
                    <div key={s.id} className="py-4">
                      <p className="text-[15px] font-bold text-[#102D24]">{s.role}</p>
                      <p className="text-[13px] font-medium text-[#52665D]">{s.date}, {s.startTime} – {s.endTime}</p>
                      <p className="mt-1.5 text-[14px] font-semibold text-[#00543B]">{s.people.map((a) => a.name).join(', ')}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {short.length > 0 && (
              <>
                <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
                  {tr('STILL BELOW MINIMUM')}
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
                          {tr('{0}, {1} – {2} · {3} of {4}', s.date, s.startTime, s.endTime, s.registered, s.min)}
                        </p>
                      </div>
                      <StatusBadge tone="error">{tr('Need {0}', s.min - s.registered)}</StatusBadge>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            {tr('Everyone who gets a shift is notified.')}
          </p>
          <Button
            variant="primary"
            disabled={!plan?.length || busy}
            onClick={handleConfirm}
          >
            {plan?.length === 0 ? tr('Nobody else fits') : tr('Confirm assignments')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
