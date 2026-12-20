import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { Icon } from '../../components/ui/Icon';
import { Select } from '../../components/ui/Input';
import { PageTransition } from '../../components/ui/Overlays';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TopBar } from '../../components/ui/TopBar';
import type { ShiftItem, TeamMember } from '../../data/types';
import { api } from '../../lib/api';
import { fmtAvailability, fmtMinutes, fmtTime, fullName, type Slot } from '../../lib/format';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/* Pieces the organizer and coordinator screens share. */

export const shiftLine = (s: ShiftItem) => `${s.role}  ·  ${s.date}  ·  ${s.startTime} – ${s.endTime}`;

export const coverage = (s: ShiftItem) => {
  if (s.ended) return { text: tr('Finished'), tone: 'checked-out' as const };
  const need = s.min - s.registered;
  if (need > 0) return { text: tr('Need {0}', need), tone: 'error' as const };
  return s.full ? { text: tr('Full'), tone: 'restricted' as const } : { text: tr('Covered'), tone: 'confirmed' as const };
};

export const memberTone = (m: TeamMember) =>
  m.status === 'Present' || m.status === 'Late' ? 'checked-in'
    : m.status === 'Checked out' ? 'checked-out'
      : m.status === 'Absent' ? 'error' : 'pending';

export const memberTimes = (m: TeamMember) => {
  if (m.checkOut) return `${fmtTime(m.checkIn)} – ${fmtTime(m.checkOut)}  ·  ${fmtMinutes(m.minutes)}`;
  if (m.checkIn) return tr('Arrived {0}', fmtTime(m.checkIn));
  if (m.status !== 'Expected') return tr('Marked by hand');
  const said = m.confirmed ? tr('Said they’re coming') : tr('Not confirmed yet');
  return m.part ? `${m.part}  ·  ${said}` : said;
};

/**
 * Which of my shifts a page is about: ?shift=, else the current one. Teams
 * overlap at handover, so a coordinator must be able to go back and check out
 * the shift that just ended.
 */
export const useMyShift = (fallback: ShiftItem | null) => {
  const { myLed } = useApp();
  const [params] = useSearchParams();
  return myLed.find((s) => s.id === params.get('shift')) ?? fallback;
};

export const ShiftPicker: React.FC<{ value: string }> = ({ value }) => {
  const { myLed } = useApp();
  const [, setParams] = useSearchParams();
  if (myLed.length < 2) return null;
  return (
    <div className="mb-4">
      <Select label={tr('Shift')} value={value} onChange={(e) => setParams({ shift: e.target.value }, { replace: true })}>
        {myLed.map((s) => <option key={s.id} value={s.id}>{shiftLine(s)}</option>)}
      </Select>
    </div>
  );
};

type Mark = 'in' | 'out' | 'absent' | 'undo';

/** For when a pass can't be scanned. Hours count from these times too. */
export const MarkButtons: React.FC<{ member: TeamMember }> = ({ member }) => {
  const { act } = useApp();
  const [busy, setBusy] = useState(false);
  const button = (mark: Mark, text: string, label: string, done: string, variant: 'lime' | 'outline' = 'outline') => (
    <Button key={mark} size="sm" variant={variant} fullWidth={false} disabled={busy} aria-label={label}
      onClick={async () => {
        setBusy(true);
        await act(() => api('/coordinator/mark', { body: { volunteer_id: member.id, shift_id: member.shiftId, mark } }), done);
        setBusy(false);
      }}>
      {text}
    </Button>
  );
  const name = member.shortName;
  const here = member.status === 'Present' || member.status === 'Late';
  return (
    <>
      {member.status === 'Expected' && button('in', tr('Here'), tr('Mark {0} present', name), tr('{0} checked in', name), 'lime')}
      {member.status === 'Expected' && button('absent', tr('Absent'), tr('Mark {0} absent', name), tr('{0} marked {1}', name, tr('absent')))}
      {here && button('out', tr('Check out'), tr('Check out {0}', name), tr('{0} checked out', name), 'lime')}
      {member.status !== 'Expected' && button('undo', tr('Undo'), tr('Undo for {0}', name), tr('Undone'))}
    </>
  );
};

export interface Candidate {
  id: string;
  name: string;
  fit: 'fits' | 'unknown' | 'outside' | 'overlap';
  availability: string;
}

export const FIT: Record<Candidate['fit'], { tag: string; tone: 'checked-in' | 'confirmed' | 'checked-out' | 'error' }> = {
  fits: { tag: 'Available', tone: 'checked-in' },
  unknown: { tag: 'No times given', tone: 'confirmed' },
  outside: { tag: 'Other hours', tone: 'checked-out' },
  overlap: { tag: 'Overlap', tone: 'error' },
};

/** null while loading. */
export const useCandidates = (shiftId: string) => {
  const { showToast } = useApp();
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<{ candidates: { id: string; first_name: string | null; last_name: string | null; availability: Slot[]; fit: Candidate['fit'] }[] }>(
      `/staff/shifts/${shiftId}/candidates`
    )
      .then((r) => {
        if (cancelled) return;
        setCandidates(r.candidates.map((c) => ({
          id: c.id, name: fullName(c.first_name, c.last_name), fit: c.fit, availability: fmtAvailability(c.availability),
        })));
      })
      .catch((e: Error) => { if (!cancelled) { setCandidates([]); showToast(e.message, true); } });
    return () => { cancelled = true; };
  }, [shiftId, showToast]);
  return candidates;
};

interface Invite { volunteer_id: string; name: string; status: 'pending' | 'accepted' | 'checked_in' }
const INVITE = {
  pending: { text: 'Pending', tone: 'pending' },
  accepted: { text: 'Accepted', tone: 'confirmed' },
  checked_in: { text: 'Here', tone: 'checked-in' },
} as const;

const card =
  'flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2';

export const ReplacementPage: React.FC<{ shift: ShiftItem; back: string; team: string; scan: string }> = ({
  shift, back, team, scan,
}) => {
  const navigate = useNavigate();
  const { act, showToast } = useApp();
  const candidates = useCandidates(shift.id);
  const [invites, setInvites] = useState<Invite[]>([]);

  const loadInvites = useCallback(
    () => api<{ invites: Invite[] }>(`/staff/shifts/${shift.id}/invites`)
      .then((r) => setInvites(r.invites))
      .catch((e: Error) => showToast(e.message, true)),
    [shift.id, showToast]
  );
  // `shift.registered` changes when somebody accepts.
  useEffect(() => { void loadInvites(); }, [loadInvites, shift.registered]);

  const invite = async (ids: string[]) => {
    const ok = await act(
      () => api(`/staff/shifts/${shift.id}/invites`, { body: { volunteer_ids: ids } }),
      ids.length === 1 ? tr('Invite sent') : tr('{0} invites sent', ids.length)
    );
    if (ok) await loadInvites();
  };

  const invited = new Set(invites.map((i) => i.volunteer_id));
  // People who gave other hours can still be asked one by one; "Invite all" leaves them out.
  const order: Candidate['fit'][] = ['fits', 'unknown', 'outside'];
  const askable = (candidates ?? [])
    .filter((c) => order.includes(c.fit) && !invited.has(c.id))
    .sort((a, b) => order.indexOf(a.fit) - order.indexOf(b.fit));
  const free = askable.filter((c) => c.fit !== 'outside');
  const need = shift.min - shift.registered;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Find replacement')} onBack={() => navigate(back)} />
      <main className={card}>
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">{tr('FIND REPLACEMENT')}</h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">{shiftLine(shift)}</p>

        <div className="mt-4 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[15px] font-bold text-[#102D24]">
            {shift.full ? tr('This shift is full') : need > 0 ? tr('{0} more needed', need) : tr('Minimum reached')}
          </p>
          <p className="text-[13px] font-medium text-[#52665D]">
            {tr('{0} registered · Min {1}{2}', shift.registered, shift.min, shift.full && (' '+tr('· Raise the maximum to add someone')))}
          </p>
        </div>

        {invites.length > 0 && (
          <>
            <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">{tr('INVITATIONS')}</h2>
            <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
              {invites.map((i) => (
                <div key={i.volunteer_id} className="flex items-center justify-between py-4">
                  <p className="text-[15px] font-bold text-[#102D24]">{i.name}</p>
                  <StatusBadge tone={INVITE[i.status].tone}>{INVITE[i.status].text}</StatusBadge>
                </div>
              ))}
            </div>
          </>
        )}

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">{tr('CAN BE INVITED')}</h2>
        {candidates && askable.length === 0 && <Empty icon="person_search" title={tr('Nobody else is free for this shift')} />}
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {askable.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 py-4">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">
                  {c.fit === 'unknown' ? tr('Hasn’t said when they’re free') : c.fit === 'outside' ? tr('Gave other hours: {0}', c.availability) : c.availability}
                </p>
              </div>
              <Button size="sm" variant="lime" fullWidth={false} disabled={shift.full} aria-label={tr('Invite {0}', c.name)} onClick={() => invite([c.id])}>
                {tr('Invite')}
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-8">
          <p className="text-center text-[12px] font-medium text-[#52665D]">
            {tr('They get a notification and join the shift from the app.')}
          </p>
          {free.length > 1 && !shift.full && (
            <Button variant="primary" onClick={() => invite(free.map((c) => c.id))}>{tr('Invite all {0}', free.length)}</Button>
          )}
          {invites.some((i) => i.status === 'accepted') && (
            <Button variant="primary" onClick={() => navigate(scan)}>
              <Icon name="qr_code_scanner" size={19} /> {tr('Check in who arrived')}
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate(team)}>{tr('View team')}</Button>
        </div>
      </main>
    </PageTransition>
  );
};
