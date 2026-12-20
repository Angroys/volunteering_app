import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { useContacts } from './ChatPage';
import { PushToggle } from '../shared/account';
import { NotConnected } from '../../components/ui/Empty';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';
import { useI18n } from '../../i18n/I18nContext';

const ICONS: Record<string, string> = {
  reminder: 'schedule', announcement: 'campaign', assigned: 'event_available', invite: 'person_add',
  swap: 'swap_horiz', swap_request: 'swap_horiz', cancelled: 'event_busy',
};

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { prefs, setPref, notifications, messages, shifts, refresh, showToast } = useApp();
  const contacts = useContacts();
  const { t } = useI18n();
  // Keep the "New" labels while the page is open, even though opening it marks them read.
  const [fresh] = useState(() => new Set(notifications.filter((n) => n.unread).map((n) => n.id)));

  useEffect(() => {
    if (fresh.size) api('/me/notifications/read', { method: 'POST' }).then(refresh).catch(() => {});
  }, [fresh, refresh]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar title={tr('Inbox')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('INBOX')}
          </h1>
        </div>

        {/* Shift Updates */}
        <h2 className="font-display mb-2 text-[17px] leading-none text-[#52665D]">
          {tr('SHIFT UPDATES')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {notifications.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nothing new.')}</p>}
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (n.kind.startsWith('swap')) return navigate('/volunteer/swap-shift');
                const shift = shifts.find((s) => s.id === n.shiftId);
                navigate(shift ? `/volunteer/event/${shift.eventId}?shift=${shift.id}` : '/volunteer/my-events');
              }}
              className="flex items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name={ICONS[n.kind] ?? 'notifications'} size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-[#102D24]">{n.title}</p>
                <p className="truncate text-[13px] font-medium text-[#52665D]">
                  {[n.body, n.time].filter(Boolean).join('  ·  ')}
                </p>
              </div>
              {fresh.has(n.id) && <span className="text-[12px] font-bold text-[#00543B]">{tr('New')}</span>}
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>
          ))}
        </div>

        {/* Messages */}
        <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
          {tr('MESSAGES')}
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {contacts.length === 0 && (
            <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('You can message your coordinator once you join a shift.')}</p>
          )}
          {contacts.map((c) => {
            const last = messages[c.id]?.at(-1);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`/volunteer/chat/${c.id}`)}
                className="flex items-center gap-3 py-4 text-left cursor-pointer"
              >
                <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#102D24]">
                  <Icon name="person" size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-[#102D24]">{c.name}</p>
                  <p className="truncate text-[13px] font-medium text-[#52665D]">{last?.text ?? c.sub}</p>
                </div>
                <span className="text-[12px] font-semibold text-[#52665D]">{last?.time}</span>
                <Icon name="chevron_right" size={20} className="text-[#102D24]" />
              </button>
            );
          })}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => setSettingsOpen(true)}>
            {tr('Reminder settings')}
          </Button>
        </div>
        </div>
      </main>

      <BottomSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={tr('REMINDERS')}
      >
        <div className="flex items-center justify-between rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-3">
          <span className="text-[14px] font-semibold text-[#102D24]">{t('lang.shortLabel')}</span>
          <LanguageSwitcher variant="compact" layoutId="lang-vol-sheet" />
        </div>
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          <PushToggle />
          {Object.entries(prefs.volunteer).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{tr(label)}</span>
              <Toggle
                checked={enabled}
                onChange={(val) => setPref('volunteer', label, val)}
                label={tr(label)}
              />
            </div>
          ))}
        </div>
        <NotConnected>{tr('The reminder choices are saved on this device only. The server doesn’t use these settings yet, so you still get every notification.')}</NotConnected>
        <Button
          variant="primary"
          className="mt-4"
          onClick={() => {
            setSettingsOpen(false);
            showToast(tr('Reminder settings saved'));
          }}
        >
          {tr('Save preferences')}
        </Button>
      </BottomSheet>
    </PageTransition>
  );
};
