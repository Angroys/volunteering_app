import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { INITIAL_CANDIDATES } from '../../data/mockData';
import { useApp } from '../../store/AppContext';

export const AttendanceHoursPage: React.FC = () => {
  const navigate = useNavigate();
  const { volunteers, showToast } = useApp();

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
      <TopBar title="Attendance & hours" onBack={() => navigate('/organizer/event/valea-morilor')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          ATTENDANCE
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          Logistics  ·  Sat, 19 Dec  ·  08:00 – 12:00
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">7</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Registered</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#00543B]">5</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">Checked out</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">2</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">No scans</p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[14px] font-semibold text-[#102D24]">Hours worked</span>
          <span className="text-[16px] font-bold text-[#00543B]">19 h 35 min</span>
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {[
            { name: 'Ana M.', time: '08:00 – 11:47', hrs: '3h 47m' },
            { name: 'Victor C.', time: '07:58 – 11:58', hrs: '4h' },
            { name: 'Elena R.', time: '08:12 – 12:00', hrs: '3h 48m' },
            { name: 'Mihai L.', time: '07:59 – 11:59', hrs: '4h' },
            { name: 'Artiom C.', time: '08:00 – 12:00', hrs: '4h' },
            { name: 'Nina P.', time: 'No scans', hrs: '0h' },
            { name: 'Andrei S.', time: 'No scans', hrs: '0h' },
          ].map((row) => (
            <div key={row.name} className="flex items-center justify-between py-3">
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{row.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{row.time}</p>
              </div>
              <span className="text-[14px] font-bold text-[#00543B]">{row.hrs}</span>
            </div>
          ))}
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

const ScheduleBlocks: React.FC = () => {
  const { shifts } = useApp();
  return (
    <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
      {shifts.map((s) => {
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
              {s.startTime} – {s.endTime}
            </p>
            <p className="mt-1.5 text-[13px] font-medium text-[#102D24] leading-relaxed">
              {s.volunteersList.join(' · ')}
            </p>
          </div>
        );
      })}
    </div>
  );
};

export const PublicSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { setSchedulePublished, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Public schedule" onBack={() => navigate('/organizer/event/valea-morilor')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          SHIFT SCHEDULE
        </h1>
        <p className="mt-1.5 text-[16px] font-bold text-[#102D24]">Valea Morilor cleanup</p>
        <p className="text-[13px] font-medium text-[#52665D]">Sat, 19 Dec  ·  Chișinău</p>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[13px] font-semibold text-[#102D24]">Total hours worked</span>
          <span className="text-[15px] font-bold text-[#00543B]">19 h 35 min</span>
        </div>

        <ScheduleBlocks />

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
  const { showToast } = useApp();

  const handleCopy = () => {
    navigator.clipboard?.writeText('https://relay.example/s/valea-morilor').catch(() => {});
    showToast('Public link copied!');
    navigate('/organizer/confirm/link');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Published schedule" onBack={() => navigate('/organizer/event/valea-morilor')} />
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
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          SHIFT SCHEDULE
        </h1>
        <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">Valea Morilor cleanup</p>
        <p className="text-[13px] font-medium text-[#52665D]">Sat, 19 Dec  ·  Chișinău</p>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3 border border-[#DDE8DF]">
          <span className="text-[13px] font-semibold text-[#102D24]">Total hours worked</span>
          <span className="text-[15px] font-bold text-[#00543B]">19 h 35 min</span>
        </div>

        <ScheduleBlocks />

        <div className="mt-8">
          <Button variant="outline" onClick={() => navigate('/login')}>
            Open Relay app
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrganizerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { orgAccessRequests } = useApp();
  const pendingCount = orgAccessRequests.filter((r) => r.status === 'Pending').length;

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
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">PROFILE</h1>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#00543B] text-[19px] font-bold text-white">
            AP
          </div>
          <div>
            <p className="text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">Alex Popa</p>
            <p className="text-[14px] font-medium text-[#52665D]">
              Lead organizer  ·  Relay Chișinău
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {[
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
              desc: 'Export volunteer hours',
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
              desc: 'Notifications and alerts',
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

        <div className="mt-7 md:hidden">
          <Button variant="outline" onClick={() => navigate('/login')}>
            Sign out
          </Button>
        </div>
        </div>
      </main>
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
  const { shifts } = useApp();
  const shift = shifts.find((s) => s.id === id) ?? shifts[0];
  const [query, setQuery] = React.useState('');

  const members = shift.volunteersList.filter((name) =>
    name.toLowerCase().includes(query.toLowerCase())
  );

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
          {members.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => navigate('/organizer/volunteer/ana')}
              className="flex items-center justify-between py-3.5 text-left cursor-pointer"
            >
              <div>
                <p className="text-[15px] font-bold text-[#102D24]">{name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">
                  {i < 5 ? ['08:00', '07:58', '08:12', '07:59', '08:00'][i] : '08:00 – 12:00'}
                </p>
              </div>
              <StatusBadge tone="confirmed">Assigned</StatusBadge>
            </button>
          ))}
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
          <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">Shift</p>
              <p className="text-[15px] font-bold text-[#102D24]">Logistics  ·  Until 12:00</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">Coverage</p>
              <p className="text-[15px] font-bold text-[#102D24]">1 replacement needed</p>
            </div>
            <div className="py-3.5">
              <p className="text-[12px] font-semibold text-[#52665D]">Coverage stays open</p>
              <p className="text-[14px] font-medium text-[#52665D]">
                The gap closes when the person checks in.
              </p>
            </div>
          </div>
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

        <div className="mt-4 rounded-[18px] bg-[#E3F5CE] p-4">
          <p className="text-[15px] font-bold text-[#102D24]">1 open spot</p>
          <p className="text-[13px] font-medium text-[#52665D]">
            Cover the rest of the shift until 12:00.
          </p>
        </div>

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
          <p className="mb-3 text-center text-[12px] font-medium text-[#52665D]">
            The first person to accept gets the spot.
          </p>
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

  const configs: Record<
    string,
    { title: string; desc: string; label: string; value: string; cta: string; to: string }
  > = {
    approved: {
      title: 'ACCESS APPROVED',
      desc: 'The new team member can now sign in.',
      label: 'Access requests',
      value: '1 request remaining',
      cta: 'Back to requests',
      to: '/organizer/access-requests',
    },
    declined: {
      title: 'REQUEST DECLINED',
      desc: 'No staff access was granted.',
      label: 'Access requests',
      value: '1 request remaining',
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
  const { orgNotifPrefs, setOrgNotifPref, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Settings" onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          NOTIFICATIONS
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          Lead organizer  ·  Relay Chișinău
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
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
