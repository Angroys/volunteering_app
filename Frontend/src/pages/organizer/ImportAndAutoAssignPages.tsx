import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { AVAILABILITY_REVIEWS, AvailabilitySlot } from '../../data/mockData';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const VolunteersListPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers } = useApp();
  const { t, formatAvailability, translateShiftRole, translateStatus, translateUserRole } = useI18n();
  const [filter, setFilter] = useState<'all' | 'available' | 'review'>('all');
  const [query, setQuery] = useState('');

  const filtered = volunteers.filter((v) => {
    const matchesQuery =
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.preferredRole.toLowerCase().includes(query.toLowerCase());
    if (!matchesQuery) return false;
    const hasAvail = (v.availabilitySlots?.length ?? 0) > 0;
    if (filter === 'available') return hasAvail;
    if (filter === 'review') return !hasAvail;
    return true;
  });

  const needsReviewCount = volunteers.filter((v) => (v.availabilitySlots?.length ?? 0) === 0).length;

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <span className="text-[14px] font-bold tracking-[-0.02em] text-[#102D24]">
            {translateUserRole('organizer')}
          </span>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[980px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="font-display text-[34px] leading-none text-[#102D24]">
              {t('vols.title')}
            </h1>
            <span className="text-[13px] font-bold text-[#52665D]">
              {t('common.total', { n: volunteers.length })}
              {needsReviewCount > 0 ? ` · ${t('vols.missingAvail', { n: needsReviewCount })}` : ''}
            </span>
          </div>

          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('vols.searchPh')}
            className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
          />

          <div className="mt-3">
            <SegmentedControl
              layoutId="org-volunteers-filter"
              value={filter}
              onChange={setFilter}
              activeColor="white"
              options={[
                { value: 'all', label: `${t('common.all')} (${volunteers.length})` },
                { value: 'available', label: t('vols.withTimes') },
                { value: 'review', label: t('vols.needsReviewCount', { n: needsReviewCount }) },
              ]}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="mt-5 rounded-[18px] bg-[#F3F8F0] p-6 text-center">
              <p className="text-[14px] font-semibold text-[#52665D]">
                {t('vols.noMatches')}
              </p>
            </div>
          ) : (
            <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              {filtered.map((v) => {
                const hasAvail = (v.availabilitySlots?.length ?? 0) > 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => navigate(`/organizer/volunteer/${v.id}`)}
                    className="flex items-center justify-between gap-3 py-3.5 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-[#102D24]">
                        {v.name}{' '}
                        <span className="text-[12px] font-medium text-[#52665D]">
                          · {t('common.ageShort', { age: v.age })}
                        </span>
                      </p>
                      <p className="truncate text-[12px] font-medium text-[#52665D]">
                        {translateShiftRole(v.preferredRole)} · {formatAvailability(v.availabilitySlots)}
                      </p>
                    </div>
                    <StatusBadge tone={hasAvail ? 'confirmed' : 'error'}>
                      {hasAvail ? translateStatus(v.status) : t('vols.noTimesBadge')}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="primary" size="md" onClick={() => navigate('/organizer/import')}>
              {t('nav.importCsv')}
            </Button>
            <Button variant="outline" size="md" onClick={() => navigate('/organizer/auto-assign')}>
              {t('nav.autoAssign')}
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
  const { volunteers, updateVolunteerAvailability, showToast } = useApp();
  const { t, formatAvailability, translateDay, translateShiftRole, translateStatus } = useI18n();
  const v = volunteers.find((item) => item.id === id) ?? volunteers[0];

  const [editOpen, setEditOpen] = useState(false);
  const [slots, setSlots] = useState<AvailabilitySlot[]>(v?.availabilitySlots ?? []);
  const [newDay, setNewDay] = useState('Sat');
  const [newFrom, setNewFrom] = useState('08:00');
  const [newUntil, setNewUntil] = useState('12:00');

  if (!v) return null;

  const openEditor = () => {
    setSlots(v.availabilitySlots ?? []);
    setEditOpen(true);
  };

  const addSlot = () => {
    if (newFrom >= newUntil) {
      showToast(t('vols.endAfterStart'));
      return;
    }
    setSlots((prev) => [
      ...prev,
      { id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, day: newDay, from: newFrom, until: newUntil },
    ]);
  };

  const saveSlots = () => {
    updateVolunteerAvailability(v.id, slots);
    showToast(t('toast.availUpdated'));
    setEditOpen(false);
  };

  const hasAvail = (v.availabilitySlots?.length ?? 0) > 0;

  const rows = [
    { label: t('common.phone'), value: v.phone },
    { label: t('common.email'), value: v.email },
    { label: t('common.age'), value: v.age < 18 ? t('vols.ageRestricted', { age: v.age }) : String(v.age) },
    { label: t('common.availability'), value: formatAvailability(v.availabilitySlots) },
    { label: t('common.preferredRole'), value: translateShiftRole(v.preferredRole) },
    { label: t('vols.currentAssign'), value: v.assignedShift ?? t('vols.notAssignedYet') },
    { label: t('vols.hoursWorked'), value: v.hoursWorked },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('vols.detailsTitle')} onBack={() => navigate('/organizer/volunteers')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">
              {v.name.toUpperCase()}
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-[#00543B]">
              {translateStatus(v.status)}  ·  {translateShiftRole(v.role)}
            </p>
          </div>
          <Button variant="lime" size="sm" fullWidth={false} onClick={openEditor}>
            {t('vols.editAvailBtn')}
          </Button>
        </div>

        {!hasAvail && (
          <div className="mt-4 flex items-center gap-2.5 rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3">
            <Icon name="warning" size={20} className="shrink-0 text-[#B42318]" />
            <p className="text-[13px] font-medium text-[#7F1D1D]">
              {t('vols.missingAvailWarn', { name: v.shortName })}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-4 py-3.5">
              <span className="text-[13px] font-medium text-[#52665D]">{r.label}</span>
              <span className="text-right text-[14px] font-bold text-[#102D24]">{r.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
          <Button variant="primary" size="md" onClick={() => navigate('/organizer/shifts')}>
            {t('vols.assignToShift')}
          </Button>
          <Button variant="outline" size="md" onClick={openEditor}>
            {t('vols.editTimes')}
          </Button>
        </div>
      </main>

      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t('vols.editAvailTitle')}
      >
        <p className="text-[13px] font-medium text-[#52665D]">
          {t('vols.editAvailDesc', { name: v.name })}
        </p>

        <div className="mt-4 flex flex-col gap-2">
          {slots.length === 0 ? (
            <p className="rounded-[14px] bg-[#F3F8F0] px-3 py-2.5 text-[12px] font-medium text-[#52665D]">
              {t('vols.noSlotsYet')}
            </p>
          ) : (
            slots.map((s, idx) => (
              <div
                key={`${s.day}-${s.from}-${idx}`}
                className="flex items-center justify-between rounded-[14px] border border-[#DDE8DF] bg-[#F3F8F0] px-3.5 py-2.5"
              >
                <span className="text-[14px] font-bold text-[#102D24]">
                  {translateDay(s.day)} · {s.from} – {s.until}
                </span>
                <button
                  type="button"
                  onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[12px] font-bold text-[#B42318] cursor-pointer"
                >
                  {t('common.remove')}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <select
            value={newDay}
            onChange={(e) => setNewDay(e.target.value)}
            className="h-[44px] rounded-[12px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-semibold text-[#102D24]"
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>{translateDay(d)}</option>
            ))}
          </select>
          <input
            type="time"
            value={newFrom}
            onChange={(e) => setNewFrom(e.target.value)}
            className="h-[44px] rounded-[12px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-semibold text-[#102D24]"
          />
          <input
            type="time"
            value={newUntil}
            onChange={(e) => setNewUntil(e.target.value)}
            className="h-[44px] rounded-[12px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-semibold text-[#102D24]"
          />
        </div>
        <button
          type="button"
          onClick={addSlot}
          className="mt-2 h-[40px] w-full rounded-full border border-[#00543B] text-[13px] font-bold text-[#00543B] cursor-pointer"
        >
          {t('vols.addTimeSlot')}
        </button>

        <div className="mt-5 flex flex-col gap-2">
          <Button variant="primary" size="md" onClick={saveSlots}>
            {t('vols.saveAvailBtn')}
          </Button>
          <Button variant="outline" size="md" onClick={() => setEditOpen(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const ImportCsvPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.importCsv')} onBack={() => navigate('/organizer/volunteers')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('import.title')}
        </h1>
        <p className="mt-2 text-[14px] font-medium text-[#52665D]">
          {t('import.desc')}
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {[
            { label: t('vols.title'), file: 'voluntari.csv', meta: t('import.volEntries') },
            { label: t('shifts.title'), file: 'ture.csv', meta: t('import.shiftEntries') },
          ].map((item) => (
            <button
              key={item.file}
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
              <span className="text-[13px] font-bold text-[#00543B]">{t('common.change')}</span>
            </button>
          ))}
        </div>

        <div className="mt-6 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[14px] font-bold text-[#102D24]">{t('import.duplicatesTitle')}</p>
          <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
            {t('import.duplicatesDesc')}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/import/preview')}>
            {t('import.reviewImport')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ImportPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { t } = useI18n();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('import.previewTitle')} onBack={() => navigate('/organizer/import')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('import.resultsHeading')}
        </h1>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">150</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('import.rowsRead')}</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#00543B]">137</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('import.unique')}</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">13</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('import.merged')}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="flex items-center justify-between py-4">
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">{t('nav.shifts')}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {t('import.shiftsSub')}
              </p>
            </div>
            <span className="text-[13px] font-bold text-[#00543B]">{t('import.loaded14')}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/organizer/import/review')}
            className="flex items-center justify-between py-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">{t('common.availability')}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {t('import.availSub')}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <StatusBadge tone="error">{t('import.toReview4')}</StatusBadge>
              <Icon name="chevron_right" size={18} className="text-[#102D24]" />
            </div>
          </button>
        </div>

        <div className="mt-5 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
            {t('import.mergedSignup')}
          </p>
          <p className="mt-1 text-[15px] font-bold text-[#102D24]">Ana Moraru</p>
          <p className="text-[13px] font-medium text-[#52665D]">
            {t('import.mergedDesc')}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast(t('toast.csvImported'));
              navigate('/organizer/shifts');
            }}
          >
            {t('import.confirmImport')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ReviewAvailabilityPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { t, localizeAvailabilityReview } = useI18n();
  const [idx, setIdx] = useState(0);
  const current = localizeAvailabilityReview(AVAILABILITY_REVIEWS[idx % AVAILABILITY_REVIEWS.length]);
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
      <TopBar title={t('import.reviewAvailTitle')} onBack={() => navigate('/organizer/import/preview')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-[34px] leading-none text-[#102D24]">
            {t('import.availHeading')}
          </h1>
          <span className="text-[14px] font-bold text-[#00543B]">
            {t('import.stepOf', { i: idx + 1, n: AVAILABILITY_REVIEWS.length })}
          </span>
        </div>

        <p className="mt-3 text-[20px] font-bold text-[#102D24]">{current.name}</p>

        <div className="mt-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#52665D]">
            {t('import.originalCsv')}
          </p>
          <p className="mt-1 text-[16px] font-bold text-[#102D24]">“{current.raw}”</p>
          <p className="mt-1 text-[13px] font-medium text-[#B91C1C]">
            {current.note} — {t('import.confirmBeforeAssign')}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <Input label={t('common.day')} value={day} onChange={(e) => setDay(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('common.from')} value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input label={t('common.until')} value={until} onChange={(e) => setUntil(e.target.value)} />
          </div>
        </div>

        <p className="mt-5 text-[12px] font-medium text-[#52665D]">
          {t('import.otherEntries')}
        </p>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          <Button variant="primary" onClick={() => nextOrBack(t('toast.availUpdated'))}>
            {t('common.saveChanges')}
          </Button>
          <Button variant="outline" onClick={() => nextOrBack(t('toast.skippedForNow'))}>
            {t('import.skipForNow')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AutoAssignPage: React.FC = () => {
  const navigate = useNavigate();
  const { events, activeEventId, setActiveEventId, volunteers, autoAssignRules, setAutoAssignRules } =
    useApp();
  const { t, localizeEvent } = useI18n();

  const activeEvent = events.find((e) => e.id === activeEventId) ?? events[0];
  const missingCount = volunteers.filter((v) => (v.availabilitySlots?.length ?? 0) === 0).length;

  const ruleDefs: { key: keyof typeof autoAssignRules; title: string; desc: string }[] = [
    { key: 'fullAvailability', title: t('autoAssign.ruleFullAvail'), desc: t('autoAssign.ruleFullAvailDesc') },
    { key: 'minimumFirst', title: t('autoAssign.ruleMinFirst'), desc: t('autoAssign.ruleMinFirstDesc') },
    { key: 'respectCapacity', title: t('autoAssign.ruleCapacity'), desc: t('autoAssign.ruleCapacityDesc') },
    { key: 'noOverlap', title: t('autoAssign.ruleNoOverlap'), desc: t('autoAssign.ruleNoOverlapDesc') },
    { key: 'preferredRoles', title: t('autoAssign.rulePreferred'), desc: t('autoAssign.rulePreferredDesc') },
    { key: 'consecutiveConsent', title: t('autoAssign.ruleConsecutive'), desc: t('autoAssign.ruleConsecutiveDesc') },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.autoAssign')} onBack={() => navigate('/organizer/shifts')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('autoAssign.title')}
        </h1>

        <label className="mt-4 flex flex-col gap-1">
          <span className="text-[12px] font-bold uppercase tracking-wide text-[#52665D]">
            {t('autoAssign.targetEvent')}
          </span>
          <select
            value={activeEvent?.id ?? ''}
            onChange={(e) => setActiveEventId(e.target.value)}
            className="h-[48px] rounded-[16px] border border-[#CDDCCF] bg-white px-3.5 text-[14px] font-bold text-[#102D24]"
          >
            {events.map((rawEv) => {
              const ev = localizeEvent(rawEv);
              return (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.ageRestriction ?? t('org.allAges')}{!ev.published ? ` · ${t('common.draft')}` : ''})
                </option>
              );
            })}
          </select>
        </label>

        {missingCount > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3">
            <p className="text-[12px] font-medium text-[#7F1D1D]">
              {t('autoAssign.skipWarn', { n: missingCount })}
            </p>
            <button
              type="button"
              onClick={() => navigate('/organizer/volunteers')}
              className="shrink-0 text-[12px] font-bold text-[#B42318] underline cursor-pointer"
            >
              {t('common.fix')}
            </button>
          </div>
        )}

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {t('autoAssign.rulesHeading')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {ruleDefs.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3 py-3.5">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{r.title}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{r.desc}</p>
              </div>
              <Toggle
                checked={autoAssignRules[r.key]}
                onChange={(val) => setAutoAssignRules({ [r.key]: val })}
                label={r.title}
              />
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate('/organizer/auto-assign/preview')}>
            {t('autoAssign.previewBtn')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const AssignmentPreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { events, activeEventId, computeAutoAssignPlan, applyAutoAssignPlan } = useApp();
  const { t, localizeEvent, translateShiftRole } = useI18n();

  const rawActiveEvent = events.find((e) => e.id === activeEventId) ?? events[0];
  const activeEvent = rawActiveEvent ? localizeEvent(rawActiveEvent) : undefined;
  const plan = useMemo(
    () => computeAutoAssignPlan(activeEvent?.id ?? 'valea-morilor'),
    [activeEvent?.id, computeAutoAssignPlan]
  );

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('autoAssign.previewTitle')} onBack={() => navigate('/organizer/auto-assign')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[760px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('autoAssign.reviewPlan')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {activeEvent?.title} {activeEvent?.ageRestriction ? `· ${t('autoAssign.enforced18')}` : ''}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[30px] leading-none text-[#00543B]">
              {plan.assignments.length}
            </p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('autoAssign.proposed')}</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#B42318]">
              {plan.shortShifts.length}
            </p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('autoAssign.belowMin')}</p>
          </div>
          <div>
            <p className="font-display text-[30px] leading-none text-[#102D24]">
              {plan.skipped.length}
            </p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{t('autoAssign.skipped')}</p>
          </div>
        </div>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {t('autoAssign.proposedMatches', { n: plan.assignments.length })}
        </h2>
        {plan.assignments.length === 0 ? (
          <p className="rounded-[16px] bg-[#F3F8F0] p-4 text-[13px] font-medium text-[#52665D]">
            {t('autoAssign.noMatches')}
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {plan.assignments.map((item, i) => (
              <div key={`${item.shiftId}-${item.volunteerId}-${i}`} className="flex items-center justify-between py-3.5">
                <div>
                  <p className="text-[15px] font-bold text-[#102D24]">
                    {item.volunteerName} → {item.shiftLabel}
                  </p>
                  <p className="text-[12px] font-medium text-[#52665D]">{item.reason}</p>
                </div>
                <StatusBadge tone="confirmed">{t('autoAssign.matchBadge')}</StatusBadge>
              </div>
            ))}
          </div>
        )}

        {plan.skipped.length > 0 && (
          <>
            <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
              {t('autoAssign.skippedVols', { n: plan.skipped.length })}
            </h2>
            <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              {plan.skipped.map((s) => (
                <div key={s.volunteerId} className="flex items-center justify-between gap-2 py-3.5">
                  <div>
                    <p className="text-[15px] font-bold text-[#102D24]">{s.volunteerName}</p>
                    <p className="text-[12px] font-medium text-[#B42318]">{s.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/organizer/volunteer/${s.volunteerId}`)}
                    className="shrink-0 rounded-full bg-[#E3F5CE] px-3 py-1.5 text-[12px] font-bold text-[#00543B] cursor-pointer"
                  >
                    {t('vols.editAvailBtn')}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {plan.shortShifts.length > 0 && (
          <>
            <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
              {t('autoAssign.needsAttention')}
            </h2>
            <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              {plan.shortShifts.map((sh) => (
                <button
                  key={sh.shiftId}
                  type="button"
                  onClick={() => navigate(`/organizer/shift/${sh.shiftId}`)}
                  className="flex items-center justify-between py-4 text-left cursor-pointer"
                >
                  <div>
                    <p className="text-[15px] font-bold text-[#102D24]">{translateShiftRole(sh.role)}</p>
                    <p className="text-[13px] font-medium text-[#52665D]">
                      {sh.time}  ·  {sh.registered} / {sh.max}
                    </p>
                  </div>
                  <StatusBadge tone="error">
                    {t('common.needCount', { n: Math.max(0, sh.min - sh.registered) })}
                  </StatusBadge>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            disabled={plan.assignments.length === 0}
            onClick={() => {
              applyAutoAssignPlan(plan);
              navigate('/organizer/shifts');
            }}
          >
            {plan.assignments.length > 0
              ? t('autoAssign.confirmAssignments', { n: plan.assignments.length })
              : t('autoAssign.nothingToApply')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
