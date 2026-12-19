import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import {
  dispatchBrowserNotification,
  getPushPermission,
  isPushSupported,
  requestPushPermission,
} from '../../utils/notifications';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    volReminderPrefs,
    setVolReminderPref,
    notificationChannels,
    updateNotificationChannels,
    messages,
    showToast,
  } = useApp();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const volNotifs = notifications.filter((n) => n.audience === 'volunteer');
  const channels = notificationChannels.volunteer;
  const lastCoordMsg = (messages.artiom ?? []).slice(-1)[0];
  const lastLiaMsg = (messages.lia ?? []).slice(-1)[0];

  const handleTogglePush = async (val: boolean) => {
    if (!val) {
      updateNotificationChannels('volunteer', { push: false });
      return;
    }
    if (!isPushSupported()) {
      showToast('Browser notifications not supported here');
      return;
    }
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      updateNotificationChannels('volunteer', { push: true });
      dispatchBrowserNotification('Relay Push Enabled', 'You’ll now receive live shift alerts.');
      showToast('Push notifications enabled!');
    } else {
      updateNotificationChannels('volunteer', { push: false });
      showToast('Notification permission denied in browser');
    }
  };

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar
        title="Inbox"
        right={
          <button
            type="button"
            onClick={() => {
              markAllNotificationsRead('volunteer');
              showToast('All marked read');
            }}
            className="text-[12px] font-bold text-[#00543B] cursor-pointer whitespace-nowrap"
          >
            Read all
          </button>
        }
      />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">
              INBOX
            </h1>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="lime"
                fullWidth={false}
                onClick={() => navigate('/volunteer/swap-shift')}
              >
                Swap shift
              </Button>
              <Button
                size="sm"
                variant="outline"
                fullWidth={false}
                onClick={() => navigate('/volunteer/split-shift')}
              >
                Split invite
              </Button>
            </div>
          </div>

          {/* Live Shift Updates */}
          <h2 className="font-display mb-2 text-[17px] leading-none text-[#52665D]">
            SHIFT UPDATES
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {volNotifs.length === 0 ? (
              <p className="py-5 text-[13px] font-medium text-[#52665D]">No notifications yet.</p>
            ) : (
              volNotifs.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(n.id);
                    navigate(n.to);
                  }}
                  className="flex items-center gap-3 py-4 text-left cursor-pointer"
                >
                  <div
                    className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${
                      !n.read ? 'bg-[#E3F5CE] text-[#00543B]' : 'bg-[#F3F8F0] text-[#52665D]'
                    }`}
                  >
                    <Icon name={n.icon} size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#102D24]">{n.title}</p>
                    <p className="truncate text-[13px] font-medium text-[#52665D]">{n.body}</p>
                  </div>
                  {!n.read ? (
                    <span className="text-[12px] font-bold text-[#00543B]">New</span>
                  ) : (
                    <span className="text-[11px] font-medium text-[#52665D]">{n.time}</span>
                  )}
                  <Icon name="chevron_right" size={20} className="text-[#102D24]" />
                </button>
              ))
            )}
          </div>

          {/* Messages */}
          <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
            MESSAGES
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <button
              type="button"
              onClick={() => navigate('/volunteer/chat/coordinator')}
              className="flex items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[12px] font-bold text-white">
                IP
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-[#102D24]">Irina P.</p>
                <p className="truncate text-[13px] font-medium text-[#52665D]">
                  {lastCoordMsg ? lastCoordMsg.text : 'Coordinator  ·  Logistics'}
                </p>
              </div>
              <span className="text-[12px] font-semibold text-[#52665D]">
                {lastCoordMsg?.time ?? '07:52'}
              </span>
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/volunteer/chat/lia')}
              className="flex items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[12px] font-bold text-[#00543B]">
                LD
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-[#102D24]">Lia D.</p>
                <p className="truncate text-[13px] font-medium text-[#52665D]">
                  {lastLiaMsg ? lastLiaMsg.text : 'Shift partner  ·  See you at 10!'}
                </p>
              </div>
              <span className="text-[12px] font-semibold text-[#52665D]">
                {lastLiaMsg?.time ?? '07:45'}
              </span>
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/volunteer/friends')}
              className="flex items-center gap-3 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#102D24]">
                <Icon name="person_add" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-[#102D24]">Friend request</p>
                <p className="truncate text-[13px] font-medium text-[#52665D]">
                  Vlad P. wants to connect.
                </p>
              </div>
              <Icon name="chevron_right" size={20} className="text-[#102D24]" />
            </button>
          </div>

          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => setSettingsOpen(true)}>
              Notification &amp; channel settings
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="DELIVERY & REMINDERS"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-[18px] bg-[#F3F8F0] p-4 border border-[#DDE8DF]">
            <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B] mb-2">
              Delivery channels
            </p>
            <div className="flex flex-col divide-y divide-[#DDE8DF]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[14px] font-semibold text-[#102D24]">In-app alerts</span>
                <Toggle
                  checked={channels.inApp}
                  onChange={(val) => updateNotificationChannels('volunteer', { inApp: val })}
                  label="In-app alerts"
                />
              </div>
              <div className="flex items-center justify-between py-2.5">
                <div>
                  <span className="text-[14px] font-semibold text-[#102D24]">Browser push</span>
                  <p className="text-[11px] text-[#52665D]">
                    Permission: {getPushPermission()}
                  </p>
                </div>
                <Toggle
                  checked={channels.push}
                  onChange={handleTogglePush}
                  label="Browser push"
                />
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[14px] font-semibold text-[#102D24]">Email digest</span>
                <Toggle
                  checked={channels.email}
                  onChange={(val) => updateNotificationChannels('volunteer', { email: val })}
                  label="Email digest"
                />
              </div>
            </div>
            {channels.email && (
              <div className="mt-2">
                <Input
                  label="Notification email"
                  type="email"
                  value={channels.emailAddress}
                  onChange={(e) =>
                    updateNotificationChannels('volunteer', { emailAddress: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          <div className="flex flex-col divide-y divide-[#DDE8DF]">
            {Object.entries(volReminderPrefs).map(([label, enabled]) => (
              <div key={label} className="flex items-center justify-between py-3">
                <span className="text-[14px] font-semibold text-[#102D24]">{label}</span>
                <Toggle
                  checked={enabled}
                  onChange={(val) => setVolReminderPref(label, val)}
                  label={label}
                />
              </div>
            ))}
          </div>

          <Button
            variant="primary"
            onClick={() => {
              setSettingsOpen(false);
              showToast('Notification channels saved');
            }}
          >
            Save preferences
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
