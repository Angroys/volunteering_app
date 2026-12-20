import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { QRScannerView } from '../../components/ui/QRScannerView';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';

interface ScanQrFlowProps {
  role: 'organizer' | 'coordinator';
  context?: 'shift' | 'incoming' | 'replacement';
}

export const ScanQrFlowPage: React.FC<ScanQrFlowProps> = ({
  role,
  context = 'shift',
}) => {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const {
    checkInVolunteer,
    checkOutVolunteer,
    lastScannedVolunteer,
    scanIncomingVolunteer,
    setReplacementStatus,
    showToast,
  } = useApp();
  const { t, translateShiftRole } = useI18n();

  const [mode, setMode] = useState<'in' | 'out'>('in');
  const [step, setStep] = useState<'scan' | 'checked-in' | 'checked-out' | 'help' | 'duplicate'>(
    'scan'
  );

  const teamRoute = role === 'organizer' ? '/organizer/shift/s1/team' : '/coordinator/team';
  const backRoute =
    context === 'incoming'
      ? '/coordinator/handover'
      : context === 'replacement'
      ? '/coordinator/replacement'
      : role === 'organizer'
      ? '/organizer/shift/s1/team'
      : '/coordinator';

  const handleSimulatedScan = () => {
    if (context === 'incoming') {
      scanIncomingVolunteer();
      showToast(t('toast.incomingCheckedIn'));
      navigate('/coordinator/handover');
      return;
    }
    if (context === 'replacement') {
      setReplacementStatus('checked-in');
      showToast(t('toast.sofiaCheckedIn'));
      navigate('/coordinator/replacement');
      return;
    }
    if (mode === 'in') {
      checkInVolunteer();
      showToast(t('toast.volCheckedIn'));
      setStep('checked-in');
    } else {
      checkOutVolunteer();
      showToast(t('toast.checkedOutCalc'));
      setStep('checked-out');
    }
  };

  const hasBottomNav = role === 'coordinator' && context === 'shift';

  if (isDesktop) {
    return (
      <PageTransition className="flex flex-col pb-12">
        <TopBar title={t('coord.scanQrPass')} onBack={() => navigate(backRoute)} />

        <main className="mx-auto flex w-full max-w-[580px] flex-1 flex-col items-center justify-center px-6 py-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-full flex-col items-center rounded-[32px] border border-[#DDE8DF] bg-white px-10 py-12 text-center shadow-[0_18px_50px_-24px_rgba(16,45,36,0.14)]"
          >
            <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
              <motion.span
                animate={{ scale: [1, 1.2, 1], opacity: [0.55, 0, 0.55] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full bg-[#E3F5CE]"
              />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="qr_code_scanner" size={38} />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#102D24] text-white">
                <Icon name="no_photography" size={18} />
              </span>
            </div>

            <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#F3F8F0] px-3.5 py-1.5 text-[12px] font-bold text-[#00543B] border border-[#DDE8DF]">
              <Icon name="smartphone" size={15} />
              <span>{t('common.mobileOnly')}</span>
            </span>

            <h1 className="font-display text-[34px] leading-[1.06] text-[#102D24]">
              {t('scan.desktopTitle')}
            </h1>
            <p className="mt-3 max-w-[400px] text-[15px] leading-relaxed font-medium text-[#52665D]">
              {t('scan.desktopDesc')}
            </p>

            <div className="mt-8 grid w-full grid-cols-2 gap-3">
              <Button variant="primary" size="md" onClick={() => navigate(teamRoute)}>
                {t('scan.openTeamAttendance')}
              </Button>
              <Button variant="outline" size="md" onClick={() => navigate(backRoute)}>
                {t('shifts.backToShift')}
              </Button>
            </div>
          </motion.div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'checked-in') {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={t('common.checkIn')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="check_circle" size={32} filled />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('scan.checkedInHeading')}
          </h1>
          <p className="mt-2 text-[17px] font-bold text-[#00543B]">
            {lastScannedVolunteer.name}  ·  {translateShiftRole(lastScannedVolunteer.role)}
          </p>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('common.event')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{t('auth.heroEventTitle')}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">08:00</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.attendance')}</p>
              <p className="text-[15px] font-bold text-[#00543B]">{t('scan.onSite')}</p>
            </div>
          </div>

          <p className="mt-5 text-[13px] font-medium text-[#52665D]">
            {t('scan.scanAgainHint', { name: lastScannedVolunteer.name.split(' ')[0] })}
          </p>

          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {t('scan.scanNext')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
              {t('common.viewTeam')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'checked-out') {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={t('common.checkOut')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="logout" size={30} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('scan.checkedOutHeading')}
          </h1>
          <p className="mt-2 text-[17px] font-bold text-[#00543B]">
            {lastScannedVolunteer.name}  ·  {translateShiftRole(lastScannedVolunteer.role)}
          </p>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('common.event')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{t('auth.heroEventTitle')}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">08:00</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.departure')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">11:47</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.hoursCredited')}</p>
              <p className="text-[18px] font-bold text-[#00543B]">3 h 47 min</p>
            </div>
          </div>

          <p className="mt-5 text-[13px] font-medium text-[#52665D]">
            {t('scan.onlyBetweenCounts')}
          </p>

          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {t('scan.scanNext')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
              {t('common.viewTeam')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'duplicate') {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={t('scan.duplicateTitle')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#FEF2F2] text-[#B91C1C]">
            <Icon name="info" size={32} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('scan.alreadyHereHeading')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {t('scan.alreadyCheckedInDesc')}
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('common.volunteer')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">Ana M.</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{t('scan.arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">
                {t('scan.noExtraTime')}
              </p>
            </div>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {t('scan.scanNext')}
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => {
                setMode('out');
                setStep('scan');
              }}
            >
              {t('common.checkOut')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'help') {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={t('scan.helpTitle')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {t('scan.helpHeading')}
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {t('scan.helpDesc')}
          </p>

          <div className="mt-5 flex flex-col gap-3">
            {[
              { title: t('scan.help1Title'), desc: t('scan.help1Desc') },
              { title: t('scan.help2Title'), desc: t('scan.help2Desc') },
              { title: t('scan.help3Title'), desc: t('scan.help3Desc') },
              { title: t('scan.help4Title'), desc: t('scan.help4Desc') },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4"
              >
                <p className="text-[15px] font-bold text-[#102D24]">{item.title}</p>
                <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-6">
            <Button variant="primary" onClick={() => setStep('scan')}>
              {t('common.retry')}
            </Button>
            <div className="grid grid-cols-2 gap-2.5">
              <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
                {t('scan.markManually')}
              </Button>
              <Button size="md" variant="lime" onClick={() => setStep('duplicate')}>
                {t('scan.duplicateScan')}
              </Button>
            </div>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className={role === 'coordinator' && context === 'shift' ? 'pb-28' : 'pb-10'}>
      <TopBar title={t('coord.scanQrPass')} onBack={() => navigate(backRoute)} />

      <main className="px-5">
        {context === 'shift' ? (
          <SegmentedControl
            layoutId={`scan-mode-${role}`}
            value={mode}
            onChange={setMode}
            activeColor="ink"
            className="mb-4"
            options={[
              { value: 'in', label: t('common.checkIn') },
              { value: 'out', label: t('common.checkOut') },
            ]}
          />
        ) : (
          <div className="mb-4 rounded-[18px] bg-[#E3F5CE] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
              {context === 'incoming' ? t('coord.nextTeam') : t('scan.replacementBadge')}
            </p>
            <p className="text-[14px] font-bold text-[#102D24]">
              {context === 'incoming'
                ? `${translateShiftRole('Logistics')}  ·  12:00 – 16:00`
                : 'Sofia R.  ·  08:20 – 12:00'}
            </p>
          </div>
        )}

        <QRScannerView
          onScan={handleSimulatedScan}
          label={mode === 'in' ? t('scan.tapCameraIn') : t('scan.tapCameraOut')}
        />

        <p className="mt-4 text-center text-[15px] font-bold text-[#102D24]">
          {context !== 'shift'
            ? t('scan.centerQr')
            : mode === 'in'
            ? t('scan.scanArrival')
            : t('scan.scanDeparture')}
        </p>
        <p className="mt-1 text-center text-[13px] font-medium text-[#52665D]">
          {mode === 'in' ? t('scan.hintIn') : t('scan.hintOut')}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button size="md" variant="outline" onClick={() => setStep('help')}>
            {t('scan.helpTitle')}
          </Button>
          <Button size="md" variant="lime" onClick={() => navigate(teamRoute)}>
            {t('scan.markManually')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
