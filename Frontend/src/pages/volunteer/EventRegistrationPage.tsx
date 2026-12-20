import React, { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const EventRegistrationPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { events, me, act, myShifts, showToast } = useApp();
  const [busy, setBusy] = useState(false);
  const ev = events.find((e) => e.id === id)!;
  const shift = ev.shifts.find((s) => s.id === params.get('shift'));
  if (!shift) return <Navigate to={`/volunteer/event/${ev.id}`} replace />;

  const handleConfirm = async () => {
    setBusy(true);
    let status = '';
    const ok = await act(async () => {
      status = (await api<{ status: string }>(`/me/shifts/${shift.id}`, { method: 'POST' })).status;
    });
    setBusy(false);
    if (!ok) return;
    showToast(status === 'joined' ? tr('Shift registered! Your QR pass is ready.') : tr('Request sent. The organizer will answer soon.'));
    navigate('/volunteer/my-events');
  };

  // The organizer approves a person once per event.
  const approved = myShifts.some((m) => m.shift.eventId === ev.id);

  const rows = [
    { label: tr('Date and time'), value: `${shift.date}   ·   ${shift.startTime} – ${shift.endTime}` },
    { label: tr('Your role'), value: shift.role },
    { label: tr('Meeting point'), value: ev.meetingPoint },
    { label: tr('Registering as'), value: me.name },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Registration')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="mt-1 h-[128px] w-full overflow-hidden rounded-[24px]">
          <img src={ev.image} alt={ev.title} className="h-full w-full object-cover" />
        </div>

        <h2 className="mt-4 text-[25px] font-bold tracking-[-0.02em] text-[#102D24]">
          {ev.title}
        </h2>

        <div className="mt-5 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rows.map((row) => (
            <div key={row.label} className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{row.label}</p>
              <p className="mt-0.5 text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                {row.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#E3F5CE] px-4 py-3.5 text-[#102D24]">
          <Icon name={approved ? 'qr_code_2' : 'how_to_reg'} size={24} className="shrink-0 text-[#00543B]" />
          <p className="text-[13px] font-semibold leading-snug">
            {approved ? tr('Your QR pass will appear in My Events.') : tr('The organizer approves who joins this event. You’ll get a notification when they answer.')}
          </p>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={busy} onClick={handleConfirm}>
            {approved ? tr('Confirm registration') : tr('Ask to join')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
