import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const EventRegistrationPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { events, profiles, canJoinEvent, registerForEvent, showToast } = useApp();
  const ev = events.find((e) => e.id === id);

  if (!ev || !ev.published) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Registration" onBack={() => navigate('/volunteer')} />
        <main className="mx-auto flex max-w-[520px] flex-col items-center px-5 py-16 text-center">
          <h1 className="font-display text-[32px] leading-none text-[#102D24]">
            EVENT UNAVAILABLE
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            You cannot register for an unpublished event.
          </p>
          <Button variant="primary" className="mt-6" fullWidth={false} onClick={() => navigate('/volunteer')}>
            Back to events
          </Button>
        </main>
      </PageTransition>
    );
  }

  const check = canJoinEvent(ev);

  const handleConfirm = () => {
    const res = registerForEvent(ev.id);
    if (!res.ok) {
      showToast(res.reason ?? 'Could not register');
      return;
    }
    showToast('Shift registered! Your QR pass is ready.');
    navigate('/volunteer/my-events');
  };

  const rows = [
    { label: 'Date and time', value: `${ev.dateShort}   ·   ${ev.timeRange}` },
    { label: 'Your role', value: ev.role },
    { label: 'Meeting point', value: ev.meetingPoint },
    { label: 'Registering as', value: `${profiles.volunteer.name} (Age ${profiles.volunteer.age})` },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Registration" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[680px] md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <div className="mt-1 h-[128px] w-full overflow-hidden rounded-[24px]">
          <img src={ev.image} alt={ev.title} className="h-full w-full object-cover object-top" />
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

        {!check.ok ? (
          <div className="mt-5 rounded-[18px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3.5 text-[#B91C1C]">
            <p className="text-[13px] font-bold">{check.reason}</p>
          </div>
        ) : (
          <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-[#E3F5CE] px-4 py-3.5 text-[#102D24]">
            <Icon name="qr_code_2" size={24} className="shrink-0 text-[#00543B]" />
            <p className="text-[13px] font-semibold leading-snug">
              Your QR pass will appear in My Events.
            </p>
          </div>
        )}

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={!check.ok} onClick={handleConfirm}>
            Confirm registration
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
