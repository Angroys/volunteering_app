import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const EventDashboardPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    events,
    activeEventId,
    setActiveEventId,
    shifts,
    volunteers,
    coordinators,
    setSchedulePublished,
    toggleEventPublished,
    deleteEvent,
    showToast,
  } = useApp();

  const [deleteSheet, setDeleteSheet] = useState(false);

  const event = events.find((e) => e.id === id) ?? events.find((e) => e.id === activeEventId) ?? events[0];

  useEffect(() => {
    if (event && event.id !== activeEventId) {
      setActiveEventId(event.id);
    }
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event) {
    return (
      <PageTransition className="pb-12">
        <TopBar title="Event dashboard" onBack={() => navigate('/organizer')} />
        <main className="px-5 md:mx-auto md:max-w-[640px]">
          <div className="rounded-[24px] border border-[#DDE8DF] bg-[#F3F8F0] p-8 text-center">
            <p className="font-display text-[26px] text-[#102D24]">EVENT NOT FOUND</p>
            <Button variant="primary" size="md" className="mt-4" onClick={() => navigate('/organizer')}>
              Back to events
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  const eventShifts = shifts.filter((s) => s.eventId === event.id);
  const shortShifts = eventShifts.filter((s) => s.registered < s.min).length;
  const totalRegistered = eventShifts.reduce((acc, s) => acc + s.registered, 0);
  const unfilledSpots = eventShifts.reduce((acc, s) => acc + Math.max(0, s.min - s.registered), 0);
  const checkedInCount = volunteers.filter((v) => v.status === 'Present').length;

  const rows = [
    {
      icon: 'schedule',
      label: 'Shifts',
      meta: shortShifts > 0 ? `${shortShifts} short` : `${eventShifts.length} ok`,
      to: '/organizer/shifts',
    },
    { icon: 'groups', label: 'Volunteers', meta: `${totalRegistered}`, to: '/organizer/volunteers' },
    {
      icon: 'badge',
      label: 'Coordinators',
      meta: `${coordinators.filter((c) => c.assigned).length}`,
      to: '/organizer/coordinators',
    },
    { icon: 'fact_check', label: 'Attendance & hours', meta: 'Live', to: '/organizer/attendance' },
    { icon: 'public', label: 'Public schedule', meta: event.published ? 'Live' : 'Hidden', to: '/organizer/schedule' },
  ];

  const handleDelete = () => {
    deleteEvent(event.id);
    setDeleteSheet(false);
    navigate('/organizer');
  };

  return (
    <PageTransition className="pb-32 md:pb-12">
      <TopBar
        title="Event dashboard"
        onBack={() => navigate('/organizer')}
        right={
          <Button
            variant="primary"
            size="sm"
            fullWidth={false}
            className="hidden md:inline-flex"
            onClick={() => {
              setSchedulePublished(true);
              showToast('Schedule published!');
              navigate('/organizer/schedule/published');
            }}
          >
            Publish schedule
          </Button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[1040px] md:px-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-6">
          <div className="relative h-[132px] w-full overflow-hidden rounded-[22px] md:h-[210px]">
            <img
              src={event.image}
              alt={event.title}
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute left-3 top-3 flex gap-2">
              <StatusBadge tone={event.published ? 'confirmed' : 'pending'}>
                {event.published ? 'Published' : 'Draft (hidden)'}
              </StatusBadge>
              {event.ageRestriction && (
                <StatusBadge tone="restricted">{event.ageRestriction}</StatusBadge>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-3 md:mt-4">
            <div>
              <h1 className="text-[23px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[28px]">
                {event.title}
              </h1>
              <p className="text-[14px] font-medium text-[#52665D]">
                {event.dateShort}  ·  {event.timeRange}  ·  {event.city}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                fullWidth={false}
                onClick={() => navigate(`/organizer/event/${event.id}/edit`)}
              >
                <Icon name="edit" size={16} className="mr-1" />
                Edit
              </Button>
              <Button
                variant={event.published ? 'secondary' : 'lime'}
                size="sm"
                fullWidth={false}
                onClick={() => toggleEventPublished(event.id)}
              >
                {event.published ? 'Unpublish' : 'Publish event'}
              </Button>
              <button
                type="button"
                onClick={() => setDeleteSheet(true)}
                className="inline-flex h-[38px] items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[13px] font-bold text-[#B42318] cursor-pointer"
              >
                <Icon name="delete" size={16} />
                Delete
              </button>
            </div>
          </div>

          {!event.published && (
            <div className="mt-3 flex items-center gap-2.5 rounded-[16px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-2.5">
              <Icon name="visibility_off" size={18} className="shrink-0 text-[#52665D]" />
              <p className="text-[12px] font-medium text-[#52665D]">
                This event is a <strong>draft</strong>. Volunteers cannot see or join it until you publish it.
              </p>
            </div>
          )}

          {/* Key Stats */}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-b border-[#DDE8DF] py-3 md:mt-5 md:gap-4 md:border-none md:py-0">
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">
                {totalRegistered}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">Registered</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#E3F5CE] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#00543B]">
                {checkedInCount}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">Checked in</p>
            </div>
            <div className="md:rounded-[20px] md:bg-[#F3F8F0] md:p-4">
              <p className="font-display text-[30px] leading-none text-[#102D24]">
                {unfilledSpots}
              </p>
              <p className="mt-1 text-[12px] font-medium text-[#52665D]">Unfilled spots</p>
            </div>
          </div>

          {/* Navigation rows */}
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-b border-[#DDE8DF] md:mt-6 md:grid md:grid-cols-2 md:gap-3 md:divide-y-0 md:border-b-0">
            {rows.map((r) => (
              <motion.button
                key={r.label}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(r.to)}
                className="flex items-center gap-3.5 py-3 text-left md:rounded-[18px] md:border md:border-[#DDE8DF] md:bg-[#F3F8F0]/55 md:p-4 md:hover:bg-[#E3F5CE]/45 transition-colors cursor-pointer"
              >
                <div className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={r.icon} size={20} />
                </div>
                <span className="flex-1 text-[15px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {r.label}
                </span>
                <span className="text-[13px] font-bold text-[#00543B]">{r.meta}</span>
                <Icon name="chevron_right" size={20} className="text-[#102D24]" />
              </motion.button>
            ))}
          </div>

          <div className="mt-4 pb-2 md:hidden">
            <Button
              variant="primary"
              onClick={() => {
                setSchedulePublished(true);
                showToast('Schedule published!');
                navigate('/organizer/schedule/published');
              }}
            >
              Publish schedule
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title="DELETE EVENT?"
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          Delete <strong>{event.title}</strong>? All {eventShifts.length} shifts and volunteer registrations for this event will be permanently removed.
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleDelete}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            Yes, delete event
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteSheet(false)}>
            Cancel
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const CoordinatorsPage: React.FC = () => {
  const navigate = useNavigate();
  const { coordinators, toggleCoordinatorAssigned, activeEventId, showToast } = useApp();
  const [query, setQuery] = React.useState('');

  const assigned = coordinators.filter((c) => c.assigned);
  const available = coordinators.filter(
    (c) => !c.assigned && c.name.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Coordinators" onBack={() => navigate(`/organizer/event/${activeEventId}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            COORDINATORS
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#52665D]">
            Assign team leads to shifts
          </p>

          <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
            ASSIGNED
          </h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {assigned.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between py-4"
              >
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{c.assignment}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  fullWidth={false}
                  onClick={() => {
                    toggleCoordinatorAssigned(c.id);
                    showToast(`${c.name} unassigned`);
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>

          <h2 className="font-display mb-2.5 mt-7 text-[17px] leading-none text-[#52665D]">
            AVAILABLE
          </h2>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search approved coordinators"
            className="mb-3 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
          />
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {available.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{c.name}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{c.assignment}</p>
                </div>
                <Button
                  size="sm"
                  variant="lime"
                  fullWidth={false}
                  onClick={() => {
                    toggleCoordinatorAssigned(c.id);
                    showToast(`${c.name} assigned`);
                  }}
                >
                  Assign
                </Button>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate('/organizer/shifts')}>
              Manage shifts
            </Button>
          </div>
        </div>
      </main>
    </PageTransition>
  );
};
