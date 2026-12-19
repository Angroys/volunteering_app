import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { volReminderPrefs, setVolReminderPref, showToast } = useApp();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <PageTransition className="flex flex-col pb-10">
      <TopBar title="Inbox" />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            INBOX
          </h1>
          <Button
            size="sm"
            variant="lime"
            fullWidth={false}
            onClick={() => navigate('/volunteer/split-shift')}
          >
            Split invite
          </Button>
        </div>

        {/* Shift Updates */}
        <h2 className="font-display mb-2 text-[17px] leading-none text-[#52665D]">
          SHIFT UPDATES
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <button
            type="button"
            onClick={() => navigate('/volunteer/my-events')}
            className="flex items-center gap-3 py-4 text-left cursor-pointer"
          >
            <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
              <Icon name="event_available" size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-[#102D24]">Confirm your shift</p>
              <p className="truncate text-[13px] font-medium text-[#52665D]">
                Valea Morilor  ·  Tomorrow at 08:00
              </p>
            </div>
            <span className="text-[12px] font-bold text-[#00543B]">New</span>
            <Icon name="chevron_right" size={20} className="text-[#102D24]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/volunteer/event/food-drive')}
            className="flex items-center gap-3 py-4 text-left cursor-pointer"
          >
            <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
              <Icon name="schedule" size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-[#102D24]">A spot opened up</p>
              <p className="truncate text-[13px] font-medium text-[#52665D]">
                Community food drive  ·  Sunday
              </p>
            </div>
            <span className="text-[12px] font-bold text-[#00543B]">New</span>
            <Icon name="chevron_right" size={20} className="text-[#102D24]" />
          </button>
        </div>

        {/* Messages */}
        <h2 className="font-display mb-2 mt-7 text-[17px] leading-none text-[#52665D]">
          MESSAGES
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <button
            type="button"
            onClick={() => navigate('/volunteer/chat/irina')}
            className="flex items-center gap-3 py-4 text-left cursor-pointer"
          >
            <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#102D24]">
              <Icon name="person" size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-[#102D24]">Irina P.</p>
              <p className="truncate text-[13px] font-medium text-[#52665D]">
                Coordinator  ·  Meet at the stairs.
              </p>
            </div>
            <span className="text-[12px] font-semibold text-[#52665D]">07:52</span>
            <Icon name="chevron_right" size={20} className="text-[#102D24]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/volunteer/chat/lia')}
            className="flex items-center gap-3 py-4 text-left cursor-pointer"
          >
            <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#102D24]">
              <Icon name="person" size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-[#102D24]">Lia D.</p>
              <p className="truncate text-[13px] font-medium text-[#52665D]">
                Shift partner  ·  See you at 10!
              </p>
            </div>
            <span className="text-[12px] font-semibold text-[#52665D]">07:45</span>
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
            Reminder settings
          </Button>
        </div>
        </div>
      </main>

      <BottomSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="REMINDERS"
      >
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {Object.entries(volReminderPrefs).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{label}</span>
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
          className="mt-4"
          onClick={() => {
            setSettingsOpen(false);
            showToast('Reminder settings saved');
          }}
        >
          Save preferences
        </Button>
      </BottomSheet>
    </PageTransition>
  );
};
