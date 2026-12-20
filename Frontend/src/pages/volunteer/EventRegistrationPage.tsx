import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

export const EventRegistrationPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { events, profiles, canJoinEvent, registerForEvent, showToast } = useApp();
  const { t, localizeEvent } = useI18n();
  const rawEv = events.find((e) => e.id === id);

  if (!rawEv || !rawEv.published) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={t('vol.registration')} onBack={() => navigate('/volunteer')} />
        <main className="mx-auto flex max-w-[520px] flex-col items-center px-5 py-16 text-center">
          <h1 className="font-display text-[32px] leading-none text-[#102D24]">
            {t('vol.eventUnavailable')}
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {t('vol.cannotRegUnpublished')}
          </p>
          <Button variant="primary" className="mt-6" fullWidth={false} onClick={() => navigate('/volunteer')}>
            {t('vol.backToEvents')}
          </Button>
        </main>
      </PageTransition>
    );
  }

  const ev = localizeEvent(rawEv);
  const check = canJoinEvent(rawEv);

  const handleConfirm = () => {
    const res = registerForEvent(rawEv.id);
    if (!res.ok) {
      showToast(res.reason ?? t('toast.couldNotRegister'));
      return;
    }
    showToast(t('toast.shiftRegistered'));
    navigate('/volunteer/my-events');
  };

  const rows = [
    { label: t('vol.dateAndTime'), value: `${ev.dateShort}   ·   ${ev.timeRange}` },
    { label: t('vol.yourRole'), value: ev.role },
    { label: t('vol.meetingPoint'), value: ev.meetingPoint },
    { label: t('vol.registeringAs'), value: `${profiles.volunteer.name} (${t('common.ageShort', { age: profiles.volunteer.age })})` },
  ];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('vol.registration')} />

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
              {t('vol.qrAppearHint')}
            </p>
          </div>
        )}

        <div className="mt-auto pt-8">
          <Button variant="primary" disabled={!check.ok} onClick={handleConfirm}>
            {t('vol.confirmRegistration')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
