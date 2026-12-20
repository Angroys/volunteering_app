import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { Select } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { PageTransition } from '../../components/ui/Overlays';
import type { ShiftItem, SwapRecord } from '../../data/types';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

const card = 'md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6';
const started = (s: ShiftItem) => !s.startsAt || new Date(s.startsAt) <= new Date();
const label = (s: ShiftItem) => `${s.role}, ${s.eventTitle} · ${s.date} ${s.startTime} – ${s.endTime}`;

export const SwapShiftPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { shifts, myShifts, upcoming, swaps, act } = useApp();
  // A shared spot can't be traded, the server refuses it.
  const mine = upcoming.filter((m) => !m.checkIn && !m.part && !started(m.shift)).map((m) => m.shift);
  // Only events an organizer already let me onto.
  const targets = shifts.filter((s) => myShifts.some((m) => m.shift.eventId === s.eventId) && !started(s) && s.registered > 0 && !upcoming.some((m) => m.shift.id === s.id));

  const [mode, setMode] = useState<'direct' | 'open'>('direct');
  const [fromId, setFromId] = useState(params.get('shift') ?? '');
  const [toId, setToId] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);

  // Fall back to the first option when the choice is gone after a reload.
  const from = mine.find((s) => s.id === fromId) ?? mine[0];
  const to = targets.find((s) => s.id === toId) ?? targets[0];
  const targetId = to?.id;
  const partner = partners.find((p) => p.id === partnerId) ?? partners[0];

  useEffect(() => {
    let cancelled = false;
    setPartners([]);
    if (targetId) {
      api<{ partners: { id: string; name: string }[] }>(`/shifts/${targetId}/partners`)
        .then((r) => { if (!cancelled) setPartners(r.partners); })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [targetId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await act(() => api('/me/swaps', {
      body: { from_shift: from.id, to_shift: to.id, partner: mode === 'direct' ? partner.id : null },
    }), mode === 'direct' ? tr('Asked {0}', partner.name) : tr('Offer posted'));
    setBusy(false);
  };
  const answer = (s: SwapRecord, accept: boolean) =>
    act(() => api(`/me/swaps/${s.id}`, { body: { accept } }), accept ? tr('Shifts swapped') : tr('Offer declined'));

  const list = (title: string, empty: string, items: SwapRecord[]) => (
    <section>
      <h2 className="font-display text-[20px] leading-none text-[#102D24]">{title}</h2>
      <div className="mt-3 flex flex-col gap-2.5">
        {items.length === 0 && <p className="text-[13px] font-medium text-[#52665D]">{empty}</p>}
        {items.map((s) => (
          <div key={s.id} className={`rounded-[18px] border border-[#DDE8DF] p-4 ${s.mine ? 'bg-[#F3F8F0]' : 'bg-[#E3F5CE]/65'}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[14px] font-bold text-[#102D24]">{s.mine ? tr('You give') : tr('{0} gives', s.requester)}: {s.from}</p>
                <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{s.mine ? tr('You take') : tr('You give')}: {s.to}</p>
                {s.mine && <p className="mt-0.5 text-[12px] font-medium text-[#52665D]">{s.partner ? tr('With {0}', s.partner) : tr('Open to anyone on that shift')}</p>}
              </div>
              <StatusBadge tone={s.status === 'Accepted' ? 'checked-in' : s.status === 'Pending' ? 'pending' : 'checked-out'}>{s.status}</StatusBadge>
            </div>
            {s.status === 'Pending' && (s.mine ? (
              <Button size="sm" variant="outline" className="mt-3"
                onClick={() => act(() => api(`/me/swaps/${s.id}`, { method: 'DELETE' }), tr('Request cancelled'))}>
                {tr('Cancel request')}
              </Button>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button size="sm" variant="primary" onClick={() => answer(s, true)}>{tr('Accept')}</Button>
                {/* An open offer isn't ours to close. */}
                {s.partner && <Button size="sm" variant="outline" onClick={() => answer(s, false)}>{tr('Decline')}</Button>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <PageTransition className="pb-12">
      <TopBar title={tr('Swap shift')} onBack={() => navigate('/volunteer/my-events')} />
      <main className="px-5 md:mx-auto md:max-w-[920px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <form onSubmit={send} className={`flex flex-col gap-4 lg:col-span-7 ${card}`}>
            <h1 className="font-display pt-1.5 md:pt-0 text-[34px] leading-none text-[#102D24]">{tr('SWAP A SHIFT')}</h1>
            <p className="text-[14px] font-medium text-[#52665D]">
              {tr('Trade your shift for someone else’s. Nothing changes until they accept.')}
            </p>
            {!from ? (
              <Empty title={tr('No shift to swap')}>{tr('You can swap a shift until it starts.')}</Empty>
            ) : !to ? (
              <Empty title={tr('Nobody to swap with yet')}>{tr('No other upcoming shift on your events has people on it.')}</Empty>
            ) : (
              <>
                <SegmentedControl layoutId="swap-mode-switch" value={mode} onChange={setMode} activeColor="ink"
                  options={[{ value: 'direct', label: tr('Ask one person') }, { value: 'open', label: tr('Ask everyone') }]} />
                <Select label={tr('Shift you give up')} value={from.id} onChange={(e) => setFromId(e.target.value)}>
                  {mine.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
                </Select>
                <Select label={tr('Shift you want')} value={to.id} onChange={(e) => setToId(e.target.value)}>
                  {targets.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
                </Select>
                {mode === 'direct' && (
                  <Select label={tr('Swap with')} value={partner?.id ?? ''} onChange={(e) => setPartnerId(e.target.value)}>
                    {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                )}
                <Button type="submit" variant="primary" disabled={busy || !partner}>
                  {mode === 'open' ? tr('Post offer') : tr('Send request')}
                </Button>
              </>
            )}
          </form>
          <div className={`mt-6 flex flex-col gap-5 lg:col-span-5 lg:mt-0 ${card}`}>
            {list(tr('OFFERS FOR YOU'), tr('No offers right now.'), swaps.filter((s) => !s.mine))}
            {list(tr('YOUR REQUESTS'), tr('You haven’t asked anyone yet.'), swaps.filter((s) => s.mine))}
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
