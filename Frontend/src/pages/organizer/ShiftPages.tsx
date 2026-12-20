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
import { useI18n } from '../../i18n/I18nContext';

export const ShiftsPage: React.FC = () => {
  const navigate = useNavigate();
  const { shifts, events, activeEventId } = useApp();
  const { t, localizeEvent, localizeShift } = useI18n();
  const [showAll, setShowAll] = useState(false);

  const rawActiveEvent = events.find((e) => e.id === activeEventId) ?? events[0];
  const activeEvent = rawActiveEvent ? localizeEvent(rawActiveEvent) : undefined;
  const visibleShifts = (showAll ? shifts : shifts.filter((s) => s.eventId === activeEvent?.id)).map(localizeShift);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar
        title={t('nav.shifts')}
        onBack={() => navigate(activeEvent ? `/organizer/event/${activeEvent.id}` : '/organizer')}
      />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[980px] md:w-full md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-[36px] leading-none text-[#102D24]">{t('shifts.title')}</h1>
              <p className="mt-1 text-[14px] font-medium text-[#52665D]">
                {showAll ? t('shifts.allEvents') : activeEvent?.title ?? t('common.event')}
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
                {t('shifts.thisEvent')}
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
                {t('shifts.allCount', { n: shifts.length })}
              </button>
            </div>
          </div>

          {visibleShifts.length === 0 ? (
            <div className="mt-6 rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-6 text-center">
              <p className="text-[15px] font-bold text-[#102D24]">{t('shifts.emptyTitle')}</p>
              <p className="mt-1 text-[13px] font-medium text-[#52665D]">
                {t('shifts.emptyDesc')}
              </p>
            </div>
          ) : (
            <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF] md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:border-none">
              {visibleShifts.map((s) => {
                const need = s.min - s.registered;
                const badge =
                  s.registered >= s.max
                    ? { text: t('common.full'), tone: 'restricted' as const }
                    : need > 0
                    ? { text: t('common.needCount', { n: need }), tone: 'error' as const }
                    : { text: t('common.covered'), tone: 'confirmed' as const };
                const rawEv = events.find((e) => e.id === s.eventId);
                const ev = rawEv ? localizeEvent(rawEv) : undefined;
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
                    <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-[#52665D]">
                      <span>{s.date} · {s.startTime} – {s.endTime}</span>
                      <span className="font-semibold text-[#102D24]">
                        {s.registered} / {s.max}  ·  {t('common.min', { n: s.min })}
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
                {t('shifts.addShift')}
              </Button>
              <Button
                size="md"
                variant="outline"
                onClick={() => navigate('/organizer/import')}
              >
                {t('nav.importCsv')}
              </Button>
            </div>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => navigate('/organizer/auto-assign')}
            >
              {t('shifts.autoAssignVols')}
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
  const { t, localizeCoordinatorAssignment } = useI18n();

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
      showToast(t('toast.newShiftAdded'));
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
      showToast(t('toast.shiftSettingsSaved'));
      navigate(`/organizer/shift/${existing.id}`);
    }
  };

  const handleDelete = () => {
    if (!existing) return;
    deleteShift(existing.id);
    showToast(t('toast.shiftDeleted'));
    setDeleteSheet(false);
    navigate('/organizer/shifts');
  };

  return (
    <PageTransition className="pb-10">
      <TopBar title={isNew ? t('shifts.newShiftTitle') : t('shifts.settingsTitle')} />

      <form
        onSubmit={handleSave}
        className="flex flex-col gap-3.5 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8"
      >
        <h1 className="font-display text-[32px] leading-none text-[#102D24]">
          {isNew ? t('shifts.addShiftHeading') : t('shifts.shiftDetailsHeading')}
        </h1>
        <Input label={t('common.role')} value={role} onChange={(e) => setRole(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Input label={t('shifts.startDate')} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label={t('shifts.endDate')} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label={t('org.startTime')} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label={t('org.endTime')} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label={t('shifts.minimum')} type="number" min={1} value={min} onChange={(e) => setMin(e.target.value)} />
          <Input label={t('shifts.maximum')} type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <Input label={t('shifts.teamTask')} value={task} onChange={(e) => setTask(e.target.value)} />

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-[#102D24]">{t('common.coordinator')}</span>
          <select
            value={coordinator}
            onChange={(e) => setCoordinator(e.target.value)}
            className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[15px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
          >
            {coordinators.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name} ({localizeCoordinatorAssignment(c.assignment)})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3.5">
          <span className="text-[14px] font-bold text-[#102D24]">{t('shifts.allowSplit')}</span>
          <Toggle checked={allowSplit} onChange={setAllowSplit} label={t('shifts.allowSplit')} />
        </div>

        <Button type="submit" variant="primary" className="mt-3">
          {isNew ? t('shifts.createShiftBtn') : t('shifts.saveShiftBtn')}
        </Button>

        {!isNew && existing && (
          <button
            type="button"
            onClick={() => setDeleteSheet(true)}
            className="mt-1 flex h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[14px] font-bold text-[#B42318] cursor-pointer"
          >
            <Icon name="delete" size={18} />
            {t('shifts.deleteShiftBtn')}
          </button>
        )}
      </form>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title={t('shifts.deleteShiftTitle')}
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('shifts.deleteShiftDesc', {
            role: existing?.role ?? '',
            start: existing?.startTime ?? '',
            end: existing?.endTime ?? '',
          })}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleDelete}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            {t('shifts.confirmDeleteShift')}
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const ShiftOverviewPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, volunteers, deleteShift, showToast } = useApp();
  const { t, localizeShift, translateStatus } = useI18n();
  const [deleteSheet, setDeleteSheet] = useState(false);

  const rawShift = shifts.find((s) => s.id === id) ?? shifts[0];
  const shift = rawShift ? localizeShift(rawShift) : undefined;
  if (!shift || !rawShift) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('shifts.overviewTitle')} onBack={() => navigate('/organizer/shifts')} />
        <main className="px-5">
          <p className="text-[14px] text-[#52665D]">{t('shifts.notFound')}</p>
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
        title={t('shifts.overviewTitle')}
        onBack={() => navigate('/organizer/shifts')}
        right={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/organizer/shift/${shift.id}/settings`)}
              className="text-[14px] font-bold text-[#00543B] cursor-pointer"
            >
              {t('common.edit')}
            </button>
            <button
              type="button"
              onClick={() => setDeleteSheet(true)}
              aria-label={t('shifts.deleteShiftBtn')}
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
          {t('shifts.coordMeta', { name: shift.coordinator })}
        </p>
        <p className="mt-3 text-[14px] font-medium text-[#52665D]">{shift.task}</p>

        <div className="mt-5 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {t('vol.registeredCount', { n: shift.registered })}
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {need > 0 ? t('common.moreNeeded', { n: need }) : t('common.covered')}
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
            {t('shifts.assignedVols')}
          </h2>
          <button
            type="button"
            onClick={() => navigate(`/organizer/shift/${shift.id}/team`)}
            className="text-[13px] font-bold text-[#00543B] cursor-pointer"
          >
            {t('common.viewAll', { n: shift.volunteersList.length })}
          </button>
        </div>

        {assignedRecords.length === 0 ? (
          <p className="rounded-[16px] bg-[#F3F8F0] p-4 text-[13px] font-medium text-[#52665D]">
            {t('shifts.noVolsAssigned')}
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
                  {translateStatus(v.status === 'Present' ? 'Present' : 'Assigned')}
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
              {t('shifts.addVolunteer')}
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}
            >
              {t('common.findReplacement')}
            </Button>
          </div>
          <Button
            size="md"
            variant="secondary"
            onClick={() => navigate('/organizer/attendance')}
          >
            {t('shifts.viewAttendance')}
          </Button>
        </div>
      </main>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title={t('shifts.deleteShiftTitle')}
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          {t('shifts.deleteShiftDesc', {
            role: shift.role,
            start: shift.startTime,
            end: shift.endTime,
          })}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              deleteShift(shift.id);
              showToast(t('toast.shiftDeleted'));
              setDeleteSheet(false);
              navigate('/organizer/shifts');
            }}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            {t('shifts.confirmDeleteShift')}
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            {t('common.cancel')}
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
  const { t, formatAvailability, localizeShift, translateShiftRole } = useI18n();
  const [query, setQuery] = useState('');

  const rawShift = shifts.find((s) => s.id === id) ?? shifts[0];
  const shift = rawShift ? localizeShift(rawShift) : undefined;
  const event = events.find((e) => e.id === rawShift?.eventId);
  const ageRestricted = event?.ageRestriction === '18+';

  const alreadyOnShift = new Set(
    (rawShift?.volunteersList ?? []).map((n) => n.toLowerCase())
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
      <TopBar title={t('shifts.assignTitle')} onBack={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('shifts.addVolHeading')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift?.role}  ·  {shift?.date}  ·  {shift?.startTime} – {shift?.endTime}
          {ageRestricted ? `  ·  ${t('shifts.only18')}` : ''}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('shifts.searchVols')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          {t('shifts.availableCount', { n: eligible.length })}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {eligible.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}/assign/${encodeURIComponent(v.name)}`)}
              className="flex items-center justify-between gap-2 py-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  {translateShiftRole(v.preferredRole)} · {t('common.ageShort', { age: v.age })} · {formatAvailability(v.availabilitySlots)}
                </p>
              </div>
              <StatusBadge tone={v.preferredRole === rawShift?.role ? 'checked-in' : 'confirmed'}>
                {v.preferredRole === rawShift?.role ? t('shifts.bestFit') : t('common.yes')}
              </StatusBadge>
            </button>
          ))}
        </div>

        {restricted.length > 0 && (
          <>
            <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
              {t('shifts.restrictedCount', { n: restricted.length })}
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
                    className="flex items-center justify-between gap-2 py-4 text-left cursor-pointer opacity-80"
                  >
                    <div>
                      <p className="text-[15px] font-bold text-[#102D24]">{v.name}</p>
                      <p className="text-[13px] font-medium text-[#52665D]">
                        {tooYoung
                          ? t('shifts.under18Reason', { age: v.age })
                          : noAvail
                          ? t('shifts.noAvailReason')
                          : formatAvailability(v.availabilitySlots)}
                      </p>
                    </div>
                    <StatusBadge tone={tooYoung ? 'error' : 'pending'}>
                      {tooYoung ? t('shifts.under18') : t('shifts.needsTime')}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate(`/organizer/shift/${shift?.id ?? 's1'}`)}>
            {t('shifts.backToShift')}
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
  const { t, formatAvailability, localizeShift } = useI18n();
  const decodedName = decodeURIComponent(name);
  const rawShift = shifts.find((s) => s.id === id) ?? shifts[0];
  const shift = localizeShift(rawShift);
  const event = events.find((e) => e.id === rawShift?.eventId);
  const vol = volunteers.find(
    (v) =>
      v.name.toLowerCase() === decodedName.toLowerCase() ||
      v.shortName.toLowerCase() === decodedName.toLowerCase()
  );

  const tooYoung = Boolean(event?.ageRestriction === '18+' && vol && vol.age < 18);
  const isFull = shift.registered >= shift.max;

  const handleConfirm = () => {
    if (tooYoung || isFull) return;
    assignVolunteerToShift(shift.id, decodedName);
    showToast(t('toast.assignedToShift', { name: decodedName, shift: shift.role }));
    navigate(`/organizer/shift/${shift.id}/team`);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('shifts.assignmentHeader')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[720px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('shifts.reviewTitle')}
        </h1>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.volunteer')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {decodedName}{vol ? ` · ${t('common.ageShort', { age: vol.age })}` : ''}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.shift')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {shift.role}  ·  {shift.startTime} – {shift.endTime}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{t('common.availability')}</p>
            <p className="text-[16px] font-bold text-[#102D24]">
              {vol ? formatAvailability(vol.availabilitySlots) : t('common.notSet')}
            </p>
          </div>
        </div>

        <h2 className="font-display mt-6 text-[18px] leading-none text-[#52665D]">
          {t('shifts.afterAssignment')}
        </h2>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-[16px] font-bold text-[#102D24]">
            {t('vol.registeredCount', { n: Math.min(shift.max, shift.registered + 1) })}
          </span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {t('common.moreNeeded', { n: Math.max(0, shift.min - (shift.registered + 1)) })}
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
              <p className="text-[14px] font-bold text-[#B42318]">{t('shifts.ageBlockTitle')}</p>
              <p className="text-[12px] font-medium text-[#7F1D1D]">
                {t('shifts.ageBlockDesc', { name: decodedName, age: vol?.age ?? '' })}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex items-center gap-3 rounded-[18px] bg-[#E3F5CE] p-4">
            <Icon name="check_circle" size={22} className="shrink-0 text-[#00543B]" filled />
            <div>
              <p className="text-[14px] font-bold text-[#102D24]">{t('shifts.noConflictsTitle')}</p>
              <p className="text-[12px] font-medium text-[#52665D]">
                {t('shifts.noConflictsDesc', { role: shift.role })}
              </p>
            </div>
          </div>
        )}

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={tooYoung || isFull} onClick={handleConfirm}>
            {tooYoung ? t('shifts.blocked18Btn') : isFull ? t('shifts.shiftFullBtn') : t('shifts.confirmAssignBtn')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
