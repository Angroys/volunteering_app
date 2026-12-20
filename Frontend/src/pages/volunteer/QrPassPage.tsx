import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { QRCodeGraphic } from '../../components/ui/QRCodeGraphic';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const QrPassPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { events } = useApp();
  const { t, localizeEvent } = useI18n();
  const rawEv = events.find((e) => e.id === id) ?? events[0];
  const ev = localizeEvent(rawEv);

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('nav.myEvents')} onBack={() => navigate('/volunteer/my-events')} />

      <main className="flex flex-1 flex-col items-center px-5 pt-4 text-center md:mx-auto md:my-4 md:w-full md:max-w-[520px] md:flex-none md:rounded-[32px] md:border md:border-[#DDE8DF] md:bg-white md:p-10">
        <h1 className="font-display text-[48px] leading-none text-[#102D24]">
          {t('qr.shiftPass')}
        </h1>
        <p className="mt-3 text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
          {ev.title}
        </p>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {ev.dateShort}   ·   {ev.timeRange}
        </p>

        <div className="my-7">
          <QRCodeGraphic value={`RELAY-${ev.id}-ARTIOM-2026`} size={180} />
        </div>

        <p className="max-w-[290px] text-[15px] font-semibold text-[#102D24]">
          {t('qr.showHint')}
        </p>
        <p className="mt-2 text-[13px] font-medium text-[#52665D]">
          {t('qr.demoPass', { role: ev.role })}
        </p>

        <div className="mt-auto w-full pt-8">
          <Button variant="primary" onClick={() => navigate('/volunteer/my-events')}>
            {t('common.done')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
