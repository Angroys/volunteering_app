import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandHeader } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const MyEventsPage: React.FC = () => {
  const navigate = useNavigate();
  const { events, registeredEventIds, confirmedShift, toggleConfirmShift, showToast } = useApp();
  const [toolsOpen, setToolsOpen] = useState(false);

  const upcoming = events.filter((e) => registeredEventIds.includes(e.id));
  const primary = upcoming[0] ?? events[0];

  const handleConfirm = () => {
    toggleConfirmShift();
    showToast(confirmedShift ? 'Confirmation cleared' : 'Attendance confirmed!');
  };

  const toolsList = [
    {
      icon: 'call_split',
      title: 'Split shift',
      desc: 'Share one spot with a partner',
      to: '/volunteer/split-shift',
    },
    {
      icon: 'chat',
      title: 'Message coordinator',
      desc: 'Irina P.  ·  Logistics',
      to: '/volunteer/chat/irina',
    },
    {
      icon: 'help',
      title: 'Request help',
      desc: 'Report an issue or ask for backup',
      to: '/volunteer/help',
    },
  ];

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => navigate('/volunteer/notifications')}
            aria-label="Inbox"
            className="relative flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] cursor-pointer"
          >
            <Icon name="notifications" size={21} />
            <span className="absolute right-[1px] top-0 h-[10px] w-[10px] rounded-full border-[1.5px] border-white bg-[#00543B]" />
          </motion.button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1080px] md:px-8 md:py-8">
        <div className="mb-3 flex items-baseline justify-between md:mb-6">
          <h1 className="font-display text-[36px] leading-none text-[#102D24] md:text-[40px]">
            MY EVENTS
          </h1>
          <span className="text-[14px] font-semibold text-[#52665D]">Upcoming</span>
        </div>

        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          <div className="lg:col-span-7">
            {/* Featured Upcoming Shift */}
            <div className="overflow-hidden rounded-[24px] border border-[#DDE8DF] bg-white p-3.5 md:p-5">
              <div className="h-[126px] w-full overflow-hidden rounded-[18px] md:h-[200px]">
                <img src={primary.image} alt={primary.title} className="h-full w-full object-cover object-top" />
              </div>
              <h2 className="mt-3 text-[21px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[24px]">
                {primary.title}
              </h2>
              <p className="mt-0.5 text-[14px] font-medium text-[#52665D]">
                {primary.dateShort}  ·  {primary.timeRange}
              </p>

              <div className="mt-3 border-t border-[#DDE8DF] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#52665D]">
                  Location
                </p>
                <p className="mt-0.5 text-[14px] font-semibold text-[#102D24]">
                  {primary.meetingPoint}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Button
                  size="md"
                  variant="primary"
                  onClick={() => navigate(`/volunteer/qr/${primary.id}`)}
                >
                  Show QR pass
                </Button>
                <Button
                  size="md"
                  variant={confirmedShift ? 'lime' : 'outline'}
                  onClick={handleConfirm}
                >
                  {confirmedShift ? 'Confirmed ✓' : 'Confirm I’m coming'}
                </Button>
              </div>
            </div>

            {/* Mobile Shift Tools Trigger */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => setToolsOpen(true)}
              className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-[#F3F8F0] p-4 text-left cursor-pointer border border-[#DDE8DF] lg:hidden"
            >
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name="handyman" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  Shift tools
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">
                  Split shift, messages and help
                </p>
              </div>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </motion.button>

            {/* Completed Section */}
            <div className="mt-7 md:rounded-[24px] md:border md:border-[#DDE8DF] md:bg-white md:p-5">
              <h3 className="font-display mb-3 text-[22px] leading-none text-[#102D24]">
                COMPLETED
              </h3>
              <div className="flex items-center gap-3.5 border-t border-b border-[#DDE8DF] py-3.5 md:border-b-0 md:pb-1">
                <img
                  src="/images/food-drive.png"
                  alt="Winter food collection"
                  className="h-[70px] w-[70px] shrink-0 rounded-[18px] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                    Winter food collection
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
                    12 Dec  ·  4 h 30 min
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  fullWidth={false}
                  onClick={() => navigate('/volunteer/event/food-drive')}
                >
                  View details
                </Button>
              </div>
            </div>
          </div>

          {/* Desktop Inline Shift Tools Panel */}
          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-8 rounded-[28px] border border-[#DDE8DF] bg-white p-6">
            <h2 className="font-display text-[24px] leading-none text-[#102D24]">
              SHIFT TOOLS
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              Manage your upcoming shift with quick actions
            </p>
            <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF]">
              {toolsList.map((tool) => (
                <button
                  key={tool.title}
                  type="button"
                  onClick={() => navigate(tool.to)}
                  className="flex items-center gap-3.5 py-4 text-left hover:bg-[#F3F8F0]/70 rounded-[16px] px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                    <Icon name={tool.icon} size={21} />
                  </div>
                  <div className="flex-1">
                    <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                      {tool.title}
                    </p>
                    <p className="text-[13px] font-medium text-[#52665D]">{tool.desc}</p>
                  </div>
                  <Icon name="chevron_right" size={21} className="text-[#102D24]" />
                </button>
              ))}
            </div>
          </aside>
        </div>
      </main>

      <BottomSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title="SHIFT TOOLS"
      >
        <div className="flex flex-col divide-y divide-[#DDE8DF]">
          {toolsList.map((tool) => (
            <button
              key={tool.title}
              type="button"
              onClick={() => {
                setToolsOpen(false);
                navigate(tool.to);
              }}
              className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                <Icon name={tool.icon} size={20} />
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {tool.title}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">{tool.desc}</p>
              </div>
              <Icon name="chevron_right" size={22} className="text-[#102D24]" />
            </button>
          ))}
        </div>
      </BottomSheet>
    </PageTransition>
  );
};
