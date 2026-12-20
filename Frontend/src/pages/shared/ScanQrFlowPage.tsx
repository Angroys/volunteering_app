import React, { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { QRScannerView } from '../../components/ui/QRScannerView';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { api } from '../../lib/api';
import { fmtMinutes, fmtTime } from '../../lib/format';
import { useApp } from '../../store/AppContext';
import { shiftLine, ShiftPicker } from './staff';
import { tr } from '../../i18n/tr';

interface ScanResult {
  name: string;
  already?: boolean;
  status?: string;
  checked_in_at: string;
  checked_out_at?: string;
  minutes_worked?: number;
}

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
  const [params] = useSearchParams();
  const { shifts, currentShift, nextShift, activeEvent, refresh, showToast } = useApp();

  const [mode, setMode] = useState<'in' | 'out'>('in');
  const [step, setStep] = useState<'scan' | 'checked-in' | 'checked-out' | 'help' | 'duplicate'>(
    'scan'
  );
  const [result, setResult] = useState<ScanResult | null>(null);

  const shift =
    shifts.find((s) => s.id === params.get('shift')) ??
    (role === 'organizer' ? activeEvent?.shifts[0] : context === 'incoming' ? nextShift : currentShift);
  if (!shift) return <Navigate to={role === 'organizer' ? '/organizer/shifts' : '/coordinator'} replace />;

  const teamRoute = role === 'organizer' ? `/organizer/shift/${shift.id}/team` : `/coordinator/team?shift=${shift.id}`;
  const backRoute =
    context === 'incoming'
      ? '/coordinator/handover'
      : context === 'replacement'
      ? `/coordinator/replacement?shift=${shift.id}`
      : role === 'organizer'
      ? teamRoute
      : '/coordinator';

  const handleScan = async (token: string) => {
    try {
      const r = await api<ScanResult>(`/coordinator/check_${mode}`, { body: { token, shift_id: shift.id } });
      setResult(r);
      setStep(mode === 'out' ? 'checked-out' : r.already ? 'duplicate' : 'checked-in');
      void refresh();
    } catch (e) {
      const msg = (e as Error).message;
      showToast(msg[0].toUpperCase() + msg.slice(1), true);
    }
  };

  const hasBottomNav = role === 'coordinator' && context === 'shift';

  if (isDesktop) {
    return (
      <PageTransition className="flex flex-col pb-12">
        <TopBar title={tr('Scan QR pass')} onBack={() => navigate(backRoute)} />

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
              <span>{tr('Mobile only')}</span>
            </span>

            <h1 className="font-display text-[34px] leading-[1.06] text-[#102D24]">
              {tr('QR SCANNER UNAVAILABLE ON DESKTOP')}
            </h1>
            <p className="mt-3 max-w-[400px] text-[15px] leading-relaxed font-medium text-[#52665D]">
              {tr('Scanning volunteer QR passes requires a mobile camera and isn’t available on desktop. Switch to a smartphone to scan passes, or manage attendance from your browser.')}
            </p>

            <div className="mt-8 grid w-full grid-cols-2 gap-3">
              <Button variant="primary" size="md" onClick={() => navigate(teamRoute)}>
                {tr('Open team attendance')}
              </Button>
              <Button variant="outline" size="md" onClick={() => navigate(backRoute)}>
                {tr('Back to shift')}
              </Button>
            </div>
          </motion.div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'checked-in' && result) {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={tr('Check in')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="check_circle" size={32} filled />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('CHECKED IN')}
          </h1>
          <p className="mt-2 text-[17px] font-bold text-[#00543B]">
            {result.name}  ·  {shift.role}
          </p>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Event')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{shift.eventTitle}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{fmtTime(result.checked_in_at)}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Attendance')}</p>
              <p className="text-[15px] font-bold text-[#00543B]">{result.status === 'late' ? tr('On site, late') : tr('On site')}</p>
            </div>
          </div>

          <p className="mt-5 text-[13px] font-medium text-[#52665D]">
            {tr('Scan this pass again when {0} leaves.', result.name.split(' ')[0])}
          </p>

          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {tr('Scan next')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
              {tr('View team')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'checked-out' && result) {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={tr('Check out')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="logout" size={30} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('CHECKED OUT')}
          </h1>
          <p className="mt-2 text-[17px] font-bold text-[#00543B]">
            {result.name}  ·  {shift.role}
          </p>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Event')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{shift.eventTitle}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{fmtTime(result.checked_in_at)}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Departure')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{fmtTime(result.checked_out_at)}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Hours credited')}</p>
              <p className="text-[18px] font-bold text-[#00543B]">{fmtMinutes(result.minutes_worked ?? 0)}</p>
            </div>
          </div>

          <p className="mt-5 text-[13px] font-medium text-[#52665D]">
            {tr('Only the time between scans counts.')}
          </p>

          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {tr('Scan next')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
              {tr('View team')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'duplicate' && result) {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={tr('Scan result')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5 pt-4">
          <div className="mb-5 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#FEF2F2] text-[#B91C1C]">
            <Icon name="info" size={32} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('ALREADY HERE')}
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            {tr('This pass has already been checked in.')}
          </p>
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Volunteer')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">{result.name}</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">{tr('Arrival')}</p>
              <p className="text-[15px] font-bold text-[#102D24]">
                {tr('{0} · No extra time added', fmtTime(result.checked_in_at))}
              </p>
            </div>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
            <Button size="md" variant="primary" onClick={() => setStep('scan')}>
              {tr('Scan next')}
            </Button>
            <Button
              size="md"
              variant="outline"
              onClick={() => {
                setMode('out');
                setStep('scan');
              }}
            >
              {tr('Check out')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  if (step === 'help') {
    return (
      <PageTransition className={`flex flex-col ${hasBottomNav ? 'pb-28' : 'pb-8'}`}>
        <TopBar title={tr('Scan help')} onBack={() => setStep('scan')} />
        <main className="flex flex-1 flex-col px-5">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('SCAN HELP')}
          </h1>
          <p className="mt-2 text-[14px] font-medium text-[#52665D]">
            {tr('If a pass doesn’t work, check the shift first.')}
          </p>

          <div className="mt-5 flex flex-col gap-3">
            {[
              { title: tr('Already checked in'), desc: tr('No extra hours were added.') },
              { title: tr('Expired pass'), desc: tr('Passes renew every two minutes. Screenshots stop working.') },
              { title: tr('Invalid QR code'), desc: tr('Ask the volunteer to reopen My Events.') },
              { title: tr('Camera unavailable'), desc: tr('Allow camera access and try again.') },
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
              {tr('Try again')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(teamRoute)}>
              {tr('Mark manually')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className={role === 'coordinator' && context === 'shift' ? 'pb-28' : 'pb-10'}>
      <TopBar title={tr('Scan QR pass')} onBack={() => navigate(backRoute)} />

      <main className="px-5">
        {context === 'shift' ? (
          <SegmentedControl
            layoutId={`scan-mode-${role}`}
            value={mode}
            onChange={setMode}
            activeColor="ink"
            className="mb-4"
            options={[
              { value: 'in', label: tr('Check in') },
              { value: 'out', label: tr('Check out') },
            ]}
          />
        ) : (
          <div className="mb-4 rounded-[18px] bg-[#E3F5CE] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#00543B]">
              {context === 'incoming' ? tr('Next team') : tr('Replacement')}
            </p>
            <p className="text-[14px] font-bold text-[#102D24]">
              {shiftLine(shift)}
            </p>
          </div>
        )}

        {context === 'shift' && (
          <p className="mb-3 text-center text-[13px] font-semibold text-[#52665D]">{shiftLine(shift)}</p>
        )}
        {role === 'coordinator' && context === 'shift' && <ShiftPicker value={shift.id} />}

        <QRScannerView
          onScan={handleScan}
          label={
            mode === 'in'
              ? tr('Point the camera at a check-in pass')
              : tr('Point the camera at a check-out pass')
          }
        />

        <p className="mt-4 text-center text-[15px] font-bold text-[#102D24]">
          {context !== 'shift'
            ? tr('Center the QR pass in the frame.')
            : mode === 'in'
            ? tr('Scan the volunteer’s pass on arrival.')
            : tr('Scan the same pass to check out.')}
        </p>
        <p className="mt-1 text-center text-[13px] font-medium text-[#52665D]">
          {mode === 'in'
            ? tr('Scan this pass again when they leave.')
            : tr('Hours are calculated from the two scans.')}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button size="md" variant="outline" onClick={() => setStep('help')}>
            {tr('Scan help')}
          </Button>
          <Button size="md" variant="lime" onClick={() => navigate(teamRoute)}>
            {tr('Mark manually')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
