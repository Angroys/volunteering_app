import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { CapacityBar } from '../../components/ui/CapacityBar';
import { Button } from '../../components/ui/Button';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const EventDetailsPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { events, registeredEventIds } = useApp();

  const ev = events.find((e) => e.id === id) ?? events[0];
  const isRegistered = registeredEventIds.includes(ev.id);
  const moreNeeded = Math.max(0, ev.min - ev.registered);

  return (
    <PageTransition className="pb-28 md:pb-12">
      <TopBar title="Event details" onBack={() => navigate('/volunteer')} />

      <main className="px-5 md:mx-auto md:max-w-[1080px] md:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Left details column */}
          <div className="lg:col-span-7 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="mt-1 h-[128px] w-full overflow-hidden rounded-[24px] md:mt-0 md:h-[260px]">
              <img
                src={ev.image}
                alt={ev.title}
                className="h-full w-full object-cover object-top"
              />
            </div>

            <h2 className="mt-4 text-[25px] font-bold leading-tight tracking-[-0.02em] text-[#102D24] md:text-[30px]">
              {ev.title}
            </h2>
            <p className="mt-1 text-[14px] font-semibold text-[#102D24] lg:hidden">
              {ev.dateShort}   ·   {ev.timeRange}   ·   {ev.duration}
            </p>

            <div className="mt-5 flex items-baseline justify-between">
              <h3 className="font-display text-[21px] leading-none text-[#102D24]">
                YOUR TASK
              </h3>
              <span className="text-[14px] font-semibold text-[#52665D]">{ev.role}</span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed font-medium text-[#52665D] md:text-[15px]">
              {ev.taskDescription}
            </p>

            <h3 className="font-display mt-6 text-[21px] leading-none text-[#102D24]">
              MEETING POINT
            </h3>
            <p className="mt-2 text-[14px] font-semibold text-[#102D24]">
              {ev.meetingPoint}
            </p>

            <div className="mt-3">
              <ChisinauMap
                height={180}
                compact
                showCityPill={false}
                showUserLocation={false}
                pins={[
                  {
                    id: ev.id,
                    label: ev.title,
                    icon: ev.mapPin.icon,
                    color: ev.mapPin.color,
                    x: 24,
                    y: 44,
                  },
                ]}
              />
            </div>
          </div>

          {/* Right sticky registration card */}
          <div className="mt-5 lg:col-span-5 lg:sticky lg:top-6 lg:mt-0 md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
            <div className="hidden lg:block mb-5 border-b border-[#DDE8DF] pb-4">
              <p className="text-[12px] font-bold uppercase tracking-wide text-[#00543B]">
                Shift summary
              </p>
              <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">
                {ev.dateShort}
              </p>
              <p className="text-[15px] font-medium text-[#52665D]">
                {ev.timeRange}   ·   {ev.duration}
              </p>
              <div className="mt-3 inline-flex rounded-full bg-[#E3F5CE] px-3 py-1 text-[12px] font-bold text-[#00543B]">
                {ev.role}
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-[16px] font-bold tracking-[-0.02em] text-[#102D24]">
                {ev.registered} registered
              </span>
              <span className="text-[14px] font-bold tracking-[-0.02em] text-[#00543B]">
                {moreNeeded > 0 ? `${moreNeeded} more needed` : 'Minimum covered'}
              </span>
            </div>

            <CapacityBar
              current={ev.registered}
              min={ev.min}
              max={ev.max}
              height="md"
              showLabels
              className="mt-2.5"
            />

            <div className="mt-6">
              {isRegistered ? (
                <Button
                  variant="secondary"
                  onClick={() => navigate(`/volunteer/qr/${ev.id}`)}
                >
                  View QR pass
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => navigate(`/volunteer/event/${ev.id}/register`)}
                >
                  Register for this shift
                </Button>
              )}
            </div>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
