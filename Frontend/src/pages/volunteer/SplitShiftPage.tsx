import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Empty } from '../../components/ui/Empty';
import { Select } from '../../components/ui/Input';
import type { SplitRecord } from '../../data/types';
import { api } from '../../lib/api';
import { shiftLine } from '../shared/staff';
import { fmtMinutes, fmtTime } from '../../lib/format';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

interface Partner { id: string; name: string; friend: boolean }
const HANDOVER_MARGIN = 15; // minutes, the server refuses anything closer to the ends

export const SplitShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { upcoming, splits, act } = useApp();
  const mine = upcoming.filter((m) => !m.checkIn && !!m.shift.startsAt && new Date(m.shift.startsAt) > new Date()).map((m) => m.shift);
  const shift = mine.find((s) => s.id === params.get('shift')) ?? mine[0];
  const incoming = splits.filter((s) => !s.shared && !s.mine);
  const current = splits.find((s) => s.shiftId === shift?.id && (s.shared || s.mine));
  const [pick, setPick] = useState(50);
  const [choosing, setChoosing] = useState(false);
  const [partners, setPartners] = useState<Partner[] | null>(null);

  const shiftId = shift?.id;
  // The shift started or was left while the sheet was open.
  useEffect(() => setChoosing(false), [shiftId]);
  useEffect(() => {
    if (!choosing || !shiftId) return;
    let cancelled = false;
    setPartners(null);
    api<{ partners: Partner[] }>(`/shifts/${shiftId}/split_partners`)
      .then((r) => { if (!cancelled) setPartners(r.partners); })
      .catch(() => { if (!cancelled) setPartners([]); });
    return () => { cancelled = true; };
  }, [choosing, shiftId]);

  const start = shift ? +new Date(shift.startsAt!) : 0;
  const total = shift?.endsAt ? (+new Date(shift.endsAt) - start) / 60_000 : 0;
  const slots = [25, 37.5, 50, 62.5, 75]
    .map((pct) => ({ pct, minutes: Math.round((total * pct) / 500) * 5 }))
    .filter((o) => o.minutes >= HANDOVER_MARGIN && o.minutes <= total - HANDOVER_MARGIN)
    .map((o) => {
      const at = new Date(start + o.minutes * 60_000).toISOString();
      return { pct: o.pct, at, time: fmtTime(at), youHours: fmtMinutes(o.minutes), partnerHours: fmtMinutes(total - o.minutes) };
    });
  const slot = slots.find((s) => s.pct === pick) ?? slots[0];

  const answer = (s: SplitRecord, accept: boolean) =>
    act(() => api(`/me/splits/${s.id}`, { body: { accept } }), accept ? tr('You share this shift now') : tr('Request declined'));
  const ask = async (p: Partner) => {
    if (!shift || !slot) return setChoosing(false);
    const ok = await act(
      () => api('/me/splits', { body: { shift_id: shift.id, partner: p.id, handover_at: slot.at } }),
      tr('Asked {0}', p.name)
    );
    if (ok) setChoosing(false);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Split shift')} onBack={() => navigate('/volunteer/my-events')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('SHARE ONE SPOT')}
        </h1>

        {incoming.map((s) => (
          <div key={s.id} className="mt-4 rounded-[20px] bg-[#E3F5CE] p-4">
            <p className="text-[15px] font-bold text-[#102D24]">{tr('{0} asks you to take the second part', s.other)}</p>
            <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{s.title}  ·  {s.when}</p>
            <p className="text-[13px] font-semibold text-[#00543B]">{tr('You start at {0}', s.handover)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <Button size="sm" variant="primary" onClick={() => answer(s, true)}>{tr('Accept')}</Button>
              <Button size="sm" variant="outline" onClick={() => answer(s, false)}>{tr('Decline')}</Button>
            </div>
          </div>
        ))}

        {!shift ? <div className="mt-5"><Empty title={tr('No shift to split')}>{tr('You can split a shift until it starts.')}</Empty></div> : <>
        {mine.length > 1 && (
          <div className="mt-4">
            <Select label={tr('Shift')} value={shift.id} onChange={(e) => setParams({ shift: e.target.value }, { replace: true })}>
              {mine.map((s) => <option key={s.id} value={s.id}>{shiftLine(s)}</option>)}
            </Select>
          </div>
        )}
        <p className="mt-2 text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
          {shift.eventTitle}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>

        {current ? (
          <div className="mt-6 rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <p className="text-[15px] font-bold text-[#102D24]">
              {current.shared ? tr('You share this shift with {0}', current.other) : tr('Waiting for {0} to answer', current.other)}
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{tr('Handover at {0}', current.handover)}</p>
            {current.shared
              ? <p className="mt-2 text-[12px] font-medium text-[#52665D]">{tr('To undo it, one of you leaves the shift. The other then has all of it.')}</p>
              : <Button size="sm" variant="outline" className="mt-3" onClick={() => act(() => api(`/me/splits/${current.id}`, { method: 'DELETE' }), tr('Request cancelled'))}>{tr('Cancel request')}</Button>}
          </div>
        ) : !shift.allowSplit || !slot ? (
          <div className="mt-6 flex flex-col gap-4">
            <Empty title={tr('This shift can’t be split')}>
              {shift.allowSplit ? tr('It’s too short for two people.') : tr('The organizer turned splitting off for it. You can still ask to swap.')}
            </Empty>
            <Button variant="primary" onClick={() => navigate(`/volunteer/swap-shift?shift=${shift.id}`)}>{tr('Swap shift')}</Button>
          </div>
        ) : <>
        {/* Handover time selector */}
        <p className="mt-7 text-[13px] font-semibold text-[#102D24]">
          {tr('Handover time')}
        </p>
        <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {slots.map((opt) => {
            const active = opt === slot;
            return (
              <motion.button
                key={opt.pct}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setPick(opt.pct)}
                className={`h-[44px] shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00543B] text-white'
                    : 'bg-[#F3F8F0] text-[#102D24] border border-[#DDE8DF]'
                }`}
              >
                {opt.time}
              </motion.button>
            );
          })}
        </div>

        {/* Visual split bar */}
        <div className="relative mt-7 h-[19px] flex items-center">
          <div className="h-[10px] w-full overflow-hidden rounded-full bg-[#E3F5CE]">
            <motion.div
              animate={{ width: `${slot.pct}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              className="h-full rounded-l-full bg-[#00543B]"
            />
          </div>
          <motion.div
            animate={{ left: `${slot.pct}%` }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="absolute top-0 h-[19px] w-[3px] -translate-x-1/2 rounded-full bg-[#102D24]"
          />
        </div>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('You')}</p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {shift.startTime} – {slot.time}   ·   {slot.youHours}
            </p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">
              {tr('Partner')}
            </p>
            <p className="mt-0.5 text-[16px] font-bold text-[#102D24]">
              {slot.time} – {shift.endTime}   ·   {slot.partnerHours}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
          <Icon name="qr_code_scanner" size={22} className="shrink-0 text-[#00543B]" />
          <div>
            <p className="text-[14px] font-bold text-[#102D24]">{tr('One spot, two passes')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {tr('The coordinator scans each pass twice.')}
            </p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => setChoosing(true)}>
            {tr('Choose partner')}
          </Button>
        </div>
        </>}
        </>}
      </main>

      <BottomSheet open={choosing && !!slot} onClose={() => setChoosing(false)} title={tr('CHOOSE PARTNER')}>
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {partners === null && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Loading…')}</p>}
          {partners?.length === 0 && (
            <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody on this event is free at that time. Your partner has to join the event first.')}</p>
          )}
          {partners?.map((p) => (
            <button key={p.id} type="button" onClick={() => ask(p)} className="flex items-center justify-between gap-3 py-4 text-left cursor-pointer">
              <span className="text-[15px] font-bold text-[#102D24]">{p.name}</span>
              <span className="text-[13px] font-bold text-[#00543B]">{p.friend ? tr('Friend') : ''}</span>
            </button>
          ))}
        </div>
      </BottomSheet>

    </PageTransition>
  );
};
