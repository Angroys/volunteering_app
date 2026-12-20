import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CANDIDATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';
import { getInitials, isPushSupported, requestPushPermission } from '../../utils/notifications';

export const AttendanceHoursPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers, activeEventId, checkInVolunteer, checkOutVolunteer, showToast } = useApp();

  const presentCount = volunteers.filter((v) => v.status === 'Present').length;
  const checkedOutCount = volunteers.filter((v) => v.status === 'Checked out').length;
  const noScansCount = volunteers.filter((v) => v.status === 'Expected').length;

  const handleExportCsv = () => {
    const header = 'Name,Status,Check-in,Check-out,Hours\n';
    const rows = volunteers
      .map((v) => `${v.shortName},${v.status},${v.checkIn ?? '-'},${v.checkOut ?? '-'},${v.hoursWorked}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance-19-dec.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('attendance-19-dec.csv downloaded');
    navigate('/organizer/confirm/export');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Attendance & hours" onBack={() => navigate(`/organizer/event/${activeEventId}`)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          ATTENDANCE
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Live team roster  ·  manual check-in/out works on desktop too
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[28px] leading-none text-[#00543B]">{presentCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Present</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{checkedOutCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Checked out</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{noScansCount}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Expected</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {volunteers.map((v) => {
            const tone =
              v.status === 'Present'
                ? 'checked-in'
                : v.status === 'Checked out'
                ? 'checked-out'
                : 'pending';
            const timeLabel =
              v.status === 'Checked out'
                ? `${v.checkIn ?? '08:00'} – ${v.checkOut ?? '11:47'} · ${v.hoursWorked}`
                : v.status === 'Present'
                ? `In ${v.checkIn ?? '08:00'}`
                : 'Not checked in';
            return (
              <div key={v.id} className="flex items-center justify-between gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-[#102D24]">{v.shortName}</p>
                  <p className="text-[12px] font-medium text-[#52665D]">{timeLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={tone}>{v.status}</StatusBadge>
                  {v.status === 'Expected' && (
                    <button
                      type="button"
                      onClick={() => checkInVolunteer(v.id)}
                      className="rounded-full bg-[#00543B] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Check in
                    </button>
                  )}
                  {v.status === 'Present' && (
                    <button
                      type="button"
                      onClick={() => checkOutVolunteer(v.id)}
                      className="rounded-full bg-[#E3F5CE] px-3 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                    >
                      Check out
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-6">
          <Button size="md" variant="primary" onClick={handleExportCsv}>
            Export CSV
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/organizer/shift/s1/team')}>
            Manage team
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

const ScheduleBlocks: React.FC<{ eventId?: string }> = ({ eventId }) => {
  const { shifts } = useApp();
  const list = eventId ? shifts.filter((s) => s.eventId === eventId) : shifts;
  return (
    <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
      {list.map((s) => {
        const need = s.min - s.registered;
        return (
          <div key={s.id} className="py-4">
            <div className="flex items-center justify-between">
              <p className="text-[16px] font-bold text-[#102D24]">{s.role}</p>
              <span className="text-[12px] font-bold text-[#00543B]">
                {s.registered} / {s.max} ·{' '}
                {s.registered >= s.max ? 'Full' : need > 0 ? `Need ${need}` : 'Covered'}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] font-semibold text-[#52665D]">
              {s.date} · {s.startTime} – {s.endTime}
            </p>
            <p className="mt-1.5 text-[13px] font-medium text-[#102D24] leading-relaxed">
              {s.volunteersList.length > 0 ? s.volunteersList.join(' · ') : 'No volunteers assigned yet'}
            </p>
          </div>
        );
      })}
    </div>
  );
};

export const PublicSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { events, activeEventId, setSchedulePublished, showToast } = useApp();
  const ev = events.find((e) => e.id === activeEventId) ?? events[0];

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Public schedule" onBack={() => navigate(`/organizer/event/${ev?.id ?? 'valea-morilor'}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          SHIFT SCHEDULE
        </h1>
        <p className="mt-1.5 text-[16px] font-bold text-[#102D24]">{ev?.title}</p>
        <p className="text-[13px] font-medium text-[#52665D]">{ev?.dateShort}  ·  {ev?.city}</p>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[13px] font-semibold text-[#102D24]">Public visibility</span>
          <span className="text-[14px] font-bold text-[#00543B]">
            {ev?.published ? 'Event published' : 'Draft — publish event first'}
          </span>
        </div>

        <ScheduleBlocks eventId={ev?.id} />

        <div className="mt-auto pt-7">
          <Button
            variant="primary"
            onClick={() => {
              setSchedulePublished(true);
              showToast('Schedule is now live');
              navigate('/organizer/schedule/published');
            }}
          >
            Publish schedule
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const PublishedSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEventId, showToast } = useApp();

  const handleCopy = () => {
    navigator.clipboard?.writeText('https://relay.example/s/valea-morilor').catch(() => {});
    showToast('Public link copied!');
    navigate('/organizer/confirm/link');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Published schedule" onBack={() => navigate(`/organizer/event/${activeEventId}`)} />
      <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[660px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
        <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
          <Icon name="public" size={28} />
        </div>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          SCHEDULE LIVE
        </h1>
        <p className="mt-2 text-[15px] font-medium text-[#52665D]">
          Anyone with the link can view the schedule.
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Event</p>
            <p className="text-[15px] font-bold text-[#102D24]">Valea Morilor cleanup</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Public link</p>
            <p className="text-[15px] font-bold text-[#00543B]">relay.example/s/valea-morilor</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Public view</p>
            <p className="text-[14px] font-medium text-[#102D24]">
              Only abbreviated volunteer names appear.
            </p>
          </div>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
          <Button size="md" variant="primary" onClick={handleCopy}>
            Copy link
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/s/valea-morilor')}>
            Preview
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const PublicGuestSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { events, schedulePublished } = useApp();
  const ev = events.find((e) => e.id === 'valea-morilor');

  const isPublic = Boolean(ev && ev.published && schedulePublished);

  return (
    <PageTransition className="flex flex-col pb-10">
      <BrandHeader
        keepOnDesktop
        right={
          <span className="rounded-full bg-[#E3F5CE] px-3 py-1 text-[11px] font-bold text-[#00543B]">
            Public schedule
          </span>
        }
        onLogoClick={() => navigate('/login')}
      />
      <main className="px-5 md:mx-auto md:w-full md:max-w-[880px] md:px-8 md:pb-12">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          {!isPublic ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-4 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#F3F8F0] text-[#52665D]">
                <Icon name="visibility_off" size={28} />
              </div>
              <h1 className="font-display text-[32px] leading-none text-[#102D24]">
                SCHEDULE UNAVAILABLE
              </h1>
              <p className="mt-2 text-[14px] font-medium text-[#52665D]">
                This event is currently unpublished or its schedule has not been shared publicly yet.
              </p>
              <div className="mt-6 inline-block">
                <Button variant="outline" size="md" fullWidth={false} onClick={() => navigate('/login')}>
                  Open Relay app
                </Button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="font-display text-[36px] leading-none text-[#102D24]">
                SHIFT SCHEDULE
              </h1>
              <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">{ev?.title}</p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {ev?.dateShort}  ·  {ev?.city}
              </p>

              <ScheduleBlocks eventId={ev?.id} />

              <div className="mt-8">
                <Button variant="outline" onClick={() => navigate('/login')}>
                  Open Relay app
                </Button>
              </div>
            </>
          )}
        </div>
      </main>
    </PageTransition>
  );
};

export const OrganizerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { orgAccessRequests, profiles, exportMyData, deleteMyAccount } = useApp();
  const pendingCount = orgAccessRequests.filter((r) => r.status === 'Pending').length;
  const profile = profiles.organizer;
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <PageTransition className="pb-28 md:pb-12">
      <BrandHeader
        right={
          <button
            type="button"
            onClick={() => navigate('/organizer/settings')}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#102D24] text-[#102D24] cursor-pointer"
          >
            <Icon name="settings" size={20} />
          </button>
        }
      />

      <main className="px-5 md:mx-auto md:max-w-[880px] md:px-8 md:py-8">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">PROFILE</h1>
            <Button
              size="sm"
              variant="lime"
              fullWidth={false}
              onClick={() => navigate('/organizer/profile/edit')}
            >
              Edit profile
            </Button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#00543B] text-[19px] font-bold text-white">
              {getInitials(profile.name)}
            </div>
            <div>
              <p className="text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">
                {profile.name}
              </p>
              <p className="text-[14px] font-medium text-[#52665D]">
                Lead organizer  ·  {profile.organization ?? 'Relay Chișinău'}
              </p>
              <p className="text-[12px] font-medium text-[#52665D]">{profile.email}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {[
              {
                icon: 'edit',
                title: 'Edit profile',
                desc: 'Name, email, phone and organization',
                to: '/organizer/profile/edit',
              },
              {
                icon: 'how_to_reg',
                title: 'Access requests',
                desc: 'Organizer and coordinator roles',
                badge: pendingCount > 0 ? String(pendingCount) : undefined,
                to: '/organizer/access-requests',
              },
              {
                icon: 'badge',
                title: 'Coordinators',
                desc: 'Manage assigned shifts',
                to: '/organizer/coordinators',
              },
              {
                icon: 'fact_check',
                title: 'Attendance & hours',
                desc: 'Check in team & export volunteer hours',
                to: '/organizer/attendance',
              },
              {
                icon: 'public',
                title: 'Public schedule',
                desc: 'Publish or share your event',
                to: '/organizer/schedule/published',
              },
              {
                icon: 'settings',
                title: 'Settings',
                desc: 'In-app, push & email notifications',
                to: '/organizer/settings',
              },
            ].map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
              >
                <div className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
                  <Icon name={item.icon} size={20} />
                </div>
                <div className="flex-1">
                  <p className="text-[15px] font-bold text-[#102D24]">{item.title}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{item.desc}</p>
                </div>
                {item.badge && (
                  <span className="flex h-[24px] min-w-[24px] items-center justify-center rounded-full bg-[#00543B] px-2 text-[12px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
                <Icon name="chevron_right" size={20} className="text-[#102D24]" />
              </button>
            ))}
          </div>

          {/* Privacy & Data (GDPR) */}
          <div className="mt-6 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-5">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">
              PRIVACY & DATA
            </h2>
            <p className="mt-1.5 text-[13px] font-medium text-[#52665D]">
              Download a JSON copy of your account data or permanently delete your account.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button size="sm" variant="outline" onClick={() => exportMyData('organizer')}>
                <Icon name="download" size={16} className="mr-1.5" />
                Export my data
              </Button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[13px] font-bold text-[#B42318] cursor-pointer"
              >
                <Icon name="delete_forever" size={17} />
                Delete account
              </button>
            </div>
          </div>

          <div className="mt-7 md:hidden">
            <Button variant="outline" onClick={() => navigate('/login')}>
              Sign out
            </Button>
          </div>
        </div>
      </main>

      <BottomSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="DELETE ACCOUNT?"
      >
        <p className="text-[14px] font-medium text-[#52665D]">
          This removes your organizer profile and preferences from Relay. You will be signed out immediately.
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              deleteMyAccount('organizer');
              setDeleteOpen(false);
              navigate('/login');
            }}
            className="h-[52px] w-full rounded-full bg-[#B42318] text-[15px] font-bold text-white cursor-pointer"
          >
            Confirm & delete account
          </button>
          <Button variant="outline" size="md" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
        </div>
      </BottomSheet>
    </PageTransition>
  );
};

export const AccessRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { orgAccessRequests, updateOrgAccessRequest, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Access requests" onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          ACCESS REQUESTS
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Relay Chișinău  ·  Lead organizer
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {orgAccessRequests.map((req) => (
            <div
              key={req.id}
              className={`rounded-[20px] border p-4 ${
                req.status === 'Pending'
                  ? 'border-[#DDE8DF] bg-[#F3F8F0]'
                  : 'border-[#DDE8DF] bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-bold text-[#102D24]">{req.name}</p>
                  <p className="text-[13px] font-semibold text-[#00543B]">{req.role}</p>
                  <p className="text-[13px] font-medium text-[#52665D]">{req.email}</p>
                </div>
                <StatusBadge
                  tone={
                    req.status === 'Approved'
                      ? 'checked-in'
                      : req.status === 'Declined'
                      ? 'error'
                      : 'pending'
                  }
                >
                  {req.status}
                </StatusBadge>
              </div>
              {req.status === 'Pending' && (
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      updateOrgAccessRequest(req.id, 'Approved');
                      showToast(`${req.name} approved`);
                      navigate('/organizer/confirm/approved');
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      updateOrgAccessRequest(req.id, 'Declined');
                      showToast(`${req.name} declined`);
                      navigate('/organizer/confirm/declined');
                    }}
                  >
                    Decline
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate('/organizer/profile')}>
            Back to profile
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftTeamPage: React.FC = () => {
  const { id = 's1' } = useParams();
  const navigate = useNavigate();
  const { shifts, volunteers, checkInVolunteer, checkOutVolunteer } = useApp();
  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  const [query, setQuery] = React.useState('');

  if (!shift) return null;

  const members = shift.volunteersList
    .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
    .map((name) => {
      const match = volunteers.find(
        (v) =>
          v.name.toLowerCase() === name.toLowerCase() ||
          v.shortName.toLowerCase() === name.toLowerCase() ||
          v.name.toLowerCase().startsWith(name.toLowerCase().split(' ')[0])
      );
      return {
        display: match?.shortName ?? name,
        record: match ?? null,
      };
    });

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Shift team" onBack={() => navigate(`/organizer/shift/${shift.id}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {shift.role.toUpperCase()}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a volunteer"
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {members.length === 0 ? (
            <p className="py-6 text-center text-[13px] font-medium text-[#52665D]">
              No matching volunteers assigned to this shift.
            </p>
          ) : (
            members.map(({ display, record }, idx) => {
              const status = record?.status ?? 'Expected';
              const tone =
                status === 'Present'
                  ? 'checked-in'
                  : status === 'Checked out'
                  ? 'checked-out'
                  : 'pending';
              return (
                <div key={`${display}-${idx}`} className="flex items-center justify-between gap-2 py-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (record) navigate(`/organizer/volunteer/${record.id}`);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="truncate text-[15px] font-bold text-[#102D24]">{display}</p>
                    <p className="text-[12px] font-medium text-[#52665D]">
                      {record?.checkIn ? `In ${record.checkIn}` : `${shift.startTime} – ${shift.endTime}`}
                    </p>
                  </button>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={tone}>{status}</StatusBadge>
                    {record && status === 'Expected' && (
                      <button
                        type="button"
                        onClick={() => checkInVolunteer(record.id)}
                        className="rounded-full bg-[#00543B] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        In
                      </button>
                    )}
                    {record && status === 'Present' && (
                      <button
                        type="button"
                        onClick={() => checkOutVolunteer(record.id)}
                        className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B] cursor-pointer"
                      >
                        Out
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          <div className="grid grid-cols-2 gap-2.5">
            <Button size="md" variant="primary" onClick={() => navigate(`/organizer/shift/${shift.id}/assign`)}>
              Add volunteer
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}>
              Find replacement
            </Button>
          </div>
          <Button size="md" variant="secondary" onClick={() => navigate('/organizer/scan')}>
            <span>Scan QR</span>
            <span className="hidden md:inline-flex rounded-full bg-[#E3F5CE] px-2 py-0.5 text-[10px] font-bold text-[#00543B]">
              Mobile only
            </span>
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgFindReplacementPage: React.FC = () => {
  const { id = 's1' } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();
  const [sent, setSent] = React.useState(false);

  if (sent) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title="Replacement request" onBack={() => setSent(false)} />
        <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[660px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
          <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="send" size={26} />
          </div>
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            INVITES SENT
          </h1>
          <p className="mt-2 text-[15px] font-medium text-[#52665D]">
            Waiting for a volunteer to accept.
          </p>
          <div className="mt-auto pt-8">
            <Button variant="primary" onClick={() => navigate(`/organizer/shift/${id}`)}>
              Back to shift
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Find replacement" onBack={() => navigate(`/organizer/shift/${id}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          FIND REPLACEMENT
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Logistics  ·  Sat, 19 Dec  ·  08:00 – 12:00
        </p>

        <h2 className="font-display mb-2 mt-6 text-[17px] leading-none text-[#52665D]">
          AVAILABLE NOW
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {INITIAL_CANDIDATES.slice(0, 3).map((c) => (
            <div key={c.id} className="flex items-center justify-between py-4">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{c.shortName}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{c.freeUntil}</p>
              </div>
              <Button
                size="sm"
                variant="lime"
                fullWidth={false}
                onClick={() => {
                  setSent(true);
                  showToast(`Invite sent to ${c.shortName}`);
                }}
              >
                Invite
              </Button>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              setSent(true);
              showToast('Invites sent to all 3 volunteers');
            }}
          >
            Invite all 3
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgConfirmationPage: React.FC = () => {
  const { type = 'approved' } = useParams();
  const navigate = useNavigate();
  const { orgAccessRequests } = useApp();
  const remaining = orgAccessRequests.filter((r) => r.status === 'Pending').length;

  const configs: Record<
    string,
    { title: string; desc: string; label: string; value: string; cta: string; to: string }
  > = {
    approved: {
      title: 'ACCESS APPROVED',
      desc: 'The new team member can now sign in.',
      label: 'Access requests',
      value: remaining === 0 ? 'All requests handled' : `${remaining} request${remaining > 1 ? 's' : ''} remaining`,
      cta: 'Back to requests',
      to: '/organizer/access-requests',
    },
    declined: {
      title: 'REQUEST DECLINED',
      desc: 'No staff access was granted.',
      label: 'Access requests',
      value: remaining === 0 ? 'All requests handled' : `${remaining} request${remaining > 1 ? 's' : ''} remaining`,
      cta: 'Back to requests',
      to: '/organizer/access-requests',
    },
    export: {
      title: 'REPORT READY',
      desc: 'Volunteer hours are ready to export.',
      label: 'File',
      value: 'attendance-19-dec.csv',
      cta: 'Done',
      to: '/organizer/attendance',
    },
    link: {
      title: 'LINK COPIED',
      desc: 'Share your public schedule with the team.',
      label: 'Public schedule',
      value: 'Valea Morilor cleanup',
      cta: 'Back to schedule',
      to: '/organizer/schedule/published',
    },
  };
  const cfg = configs[type] ?? configs.approved;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Confirmation" onBack={() => navigate(cfg.to)} />
      <main className="flex flex-1 flex-col px-5 pt-8 md:mx-auto md:max-w-[640px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-6">
        <div className="mb-6 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
          <Icon name="check_circle" size={32} filled />
        </div>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {cfg.title}
        </h1>
        <p className="mt-2 text-[15px] font-medium text-[#52665D]">{cfg.desc}</p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">Organization</p>
            <p className="text-[15px] font-bold text-[#102D24]">Relay Chișinău</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{cfg.label}</p>
            <p className="text-[15px] font-bold text-[#102D24]">{cfg.value}</p>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={() => navigate(cfg.to)}>
            {cfg.cta}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    orgNotifPrefs,
    setOrgNotifPref,
    notificationChannels,
    updateNotificationChannels,
    showToast,
  } = useApp();

  const ch = notificationChannels.organizer;

  const handleTogglePush = async (enabled: boolean) => {
    if (!enabled) {
      updateNotificationChannels('organizer', { push: false });
      return;
    }
    if (!isPushSupported()) {
      showToast('Browser push is not supported here');
      return;
    }
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      updateNotificationChannels('organizer', { push: true });
      showToast('Browser push notifications enabled');
    } else {
      updateNotificationChannels('organizer', { push: false });
      showToast('Push permission declined');
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Settings" onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          NOTIFICATIONS
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Lead organizer  ·  Delivery channels & event alerts
        </p>

        <h2 className="font-display mt-6 text-[17px] leading-none text-[#52665D]">
          DELIVERY CHANNELS
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">In-app inbox</p>
              <p className="text-[12px] text-[#52665D]">Instant alerts inside Relay</p>
            </div>
            <Toggle
              checked={ch.inApp}
              onChange={(val) => updateNotificationChannels('organizer', { inApp: val })}
              label="In-app inbox"
            />
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[15px] font-semibold text-[#102D24]">Browser push</p>
              <p className="text-[12px] text-[#52665D]">Desktop/mobile OS alerts via Notification API</p>
            </div>
            <Toggle checked={ch.push} onChange={handleTogglePush} label="Browser push" />
          </div>
          <div className="py-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold text-[#102D24]">Email digest</p>
                <p className="text-[12px] text-[#52665D]">Summary & access requests via email</p>
              </div>
              <Toggle
                checked={ch.email}
                onChange={(val) => updateNotificationChannels('organizer', { email: val })}
                label="Email digest"
              />
            </div>
            {ch.email && (
              <div className="mt-3">
                <Input
                  label="Email address"
                  type="email"
                  value={ch.emailAddress}
                  onChange={(e) =>
                    updateNotificationChannels('organizer', { emailAddress: e.target.value })
                  }
                />
              </div>
            )}
          </div>
        </div>

        <h2 className="font-display mt-6 text-[17px] leading-none text-[#52665D]">
          ALERT TYPES
        </h2>
        <div className="mt-2 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {Object.entries(orgNotifPrefs).map(([label, enabled]) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{label}</span>
              <Toggle
                checked={enabled}
                onChange={(val) => setOrgNotifPref(label, val)}
                label={label}
              />
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast('Preferences saved');
              navigate('/organizer/profile');
            }}
          >
            Save preferences
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
