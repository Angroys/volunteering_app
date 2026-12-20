import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { QRCodeGraphic } from '../../components/ui/QRCodeGraphic';
import { PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const QrPassPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { myShifts } = useApp();
  const { shift } = myShifts.find((m) => m.shift.id === id)!;
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Each pass lives two minutes, so a screenshot goes stale. Renew it early.
  useEffect(() => {
    let cancelled = false;
    const renew = () =>
      api<{ token: string }>('/me/qr')
        .then((r) => { if (!cancelled) { setToken(r.token); setError(''); } })
        .catch((e: Error) => { if (!cancelled) { setToken(null); setError(e.message); } });
    void renew();
    const timer = setInterval(renew, 90_000);
    const onShow = () => { if (document.visibilityState === 'visible') void renew(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener('visibilitychange', onShow); };
  }, []);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('My Events')} onBack={() => navigate('/volunteer/my-events')} />

      <main className="flex flex-1 flex-col items-center px-5 pt-4 text-center md:mx-auto md:my-4 md:w-full md:max-w-[520px] md:flex-none md:rounded-[32px] md:border md:border-[#DDE8DF] md:bg-white md:p-10">
        <h1 className="font-display text-[48px] leading-none text-[#102D24]">
          {tr('SHIFT PASS')}
        </h1>
        <p className="mt-3 text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
          {shift.eventTitle}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}   ·   {shift.startTime} – {shift.endTime}
        </p>

        <div className="my-7">
          <QRCodeGraphic value={token} />
        </div>

        <p className="max-w-[290px] text-[15px] font-semibold text-[#102D24]">
          {tr('Show this pass on arrival and departure.')}
        </p>
        <p className="mt-2 text-[13px] font-medium text-[#52665D]">
          {error ? tr(error) : shift.role}
        </p>

        <div className="mt-auto w-full pt-8">
          <Button variant="primary" onClick={() => navigate('/volunteer/my-events')}>
            {tr('Done')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
