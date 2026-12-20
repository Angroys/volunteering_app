import React from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BrandHeader, TopBar } from '../../components/ui/TopBar';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { Empty } from '../../components/ui/Empty';
import type { EventItem, JoinRequest, ShiftItem } from '../../data/types';
import { api, apiText } from '../../lib/api';
import { fmtDate, fmtMinutes, initials } from '../../lib/format';
import { coverage, MarkButtons, memberTimes, memberTone, ReplacementPage, shiftLine } from '../shared/staff';
import { AccountActions, PushToggle } from '../shared/account';
import { toShift, useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/** Everyone on this event's shifts, and the hours they logged. */
const useAttendance = (ev: EventItem) => {
  const { roster } = useApp();
  const rows = roster.flatMap((r) => {
    const shift = ev.shifts.find((s) => s.id === r.shiftId);
    return shift ? [{ ...r, shift }] : [];
  });
  return { rows, minutes: rows.reduce((n, r) => n + r.minutes, 0) };
};

const reportName = (ev: EventItem) => `attendance-${ev.slug}.csv`;
const publicUrl = (ev: EventItem) => `${window.location.origin}/s/${ev.slug}`;

export const AttendanceHoursPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, eventHome, showToast } = useApp();
  const ev = activeEvent!;
  const { rows, minutes } = useAttendance(ev);

  const handleExportCsv = async () => {
    try {
      const csv = await apiText(`/organizer/export.csv?event=${encodeURIComponent(ev.title)}`);
      // The BOM makes Excel read ă, ș and ț correctly.
      const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = reportName(ev);
      a.click();
      URL.revokeObjectURL(url);
      navigate('/organizer/confirm/export');
    } catch (e) {
      showToast((e as Error).message, true);
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Attendance & hours')} onBack={() => navigate(eventHome)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('ATTENDANCE')}
        </h1>
        <p className="mt-1 text-[13px] font-medium text-[#52665D]">
          {ev.title}  ·  {ev.dateShort}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-[22px] bg-[#F3F8F0] p-4">
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{rows.length}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('Registered')}</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#00543B]">{rows.filter((x) => x.checkOut).length}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('Checked out')}</p>
          </div>
          <div>
            <p className="font-display text-[28px] leading-none text-[#102D24]">{rows.filter((x) => !x.checkIn).length}</p>
            <p className="mt-1 text-[12px] font-medium text-[#52665D]">{tr('No scans')}</p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[14px] font-semibold text-[#102D24]">{tr('Hours worked')}</span>
          <span className="text-[16px] font-bold text-[#00543B]">{fmtMinutes(minutes)}</span>
        </div>

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {rows.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody is registered yet.')}</p>}
          {rows.map((row) => (
            <div key={row.shiftId + row.id} className="flex items-center justify-between py-3">
              <div className="min-w-0 break-words">
                <p className="text-[15px] font-bold text-[#102D24]">{row.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{row.shift.role}  ·  {memberTimes(row)}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap pl-3 text-[14px] font-bold text-[#00543B]">{fmtMinutes(row.minutes)}</span>
            </div>
          ))}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-6">
          <Button size="md" variant="primary" disabled={!rows.length} onClick={handleExportCsv}>
            {tr('Export CSV')}
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate('/organizer/shifts')}>
            {tr('Manage shifts')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

const ScheduleBlocks: React.FC<{ shifts: ShiftItem[] }> = ({ shifts }) => {
  if (!shifts.length) return <div className="mt-4"><Empty title={tr('No shifts yet')} /></div>;
  return (
    <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
      {shifts.map((s) => {
        return (
          <div key={s.id} className="py-4">
            <div className="flex items-center justify-between">
              <p className="text-[16px] font-bold text-[#102D24]">{s.role}</p>
              <span className="text-[12px] font-bold text-[#00543B]">
                {s.registered}{s.capped && ` / ${s.max}`} · {coverage(s).text}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] font-semibold text-[#52665D]">
              {s.date}  ·  {s.startTime} – {s.endTime}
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
  const { activeEvent, eventHome, act } = useApp();
  const ev = activeEvent!;
  const { minutes } = useAttendance(ev);
  const publish = async () => {
    const ok = ev.published
      || (await act(() => api(`/organizer/events/${ev.id}/publish`, { method: 'POST' }), tr('Schedule is now live')));
    if (ok) navigate('/organizer/schedule/published');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Public schedule')} onBack={() => navigate(eventHome)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {tr('SHIFT SCHEDULE')}
        </h1>
        <p className="mt-1.5 text-[16px] font-bold text-[#102D24]">{ev.title}</p>
        <p className="text-[13px] font-medium text-[#52665D]">{ev.dateShort}  ·  {ev.city}</p>

        <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#E3F5CE] px-4 py-3">
          <span className="text-[13px] font-semibold text-[#102D24]">{tr('Total hours worked')}</span>
          <span className="text-[15px] font-bold text-[#00543B]">{fmtMinutes(minutes)}</span>
        </div>

        <ScheduleBlocks shifts={ev.shifts} />

        <div className="mt-auto pt-7">
          <Button
            variant="primary"
            onClick={publish}
          >
            {ev.published ? tr('Share schedule') : tr('Publish schedule')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const PublishedSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { activeEvent, eventHome, showToast } = useApp();
  const ev = activeEvent;
  if (!ev) return <Navigate to="/organizer" replace />;
  if (!ev.published) return <Navigate to="/organizer/schedule" replace />;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl(ev));
      navigate('/organizer/confirm/link');
    } catch {
      showToast(tr('Couldn’t copy. Select the link and copy it by hand.'), true);
    }
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Published schedule')} onBack={() => navigate(eventHome)} />
      <main className="flex flex-1 flex-col px-5 pt-4 md:mx-auto md:max-w-[660px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-4">
        <div className="mb-5 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
          <Icon name="public" size={28} />
        </div>
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('SCHEDULE LIVE')}
        </h1>
        <p className="mt-2 text-[15px] font-medium text-[#52665D]">
          {tr('Anyone with the link can view the schedule.')}
        </p>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Event')}</p>
            <p className="text-[15px] font-bold text-[#102D24]">{ev.title}</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Public link')}</p>
            <p className="text-[15px] font-bold break-all text-[#00543B]">{publicUrl(ev)}</p>
          </div>
          <div className="py-3.5">
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Public view')}</p>
            <p className="text-[14px] font-medium text-[#102D24]">
              {tr('Only abbreviated volunteer names appear.')}
            </p>
          </div>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-8">
          <Button size="md" variant="primary" onClick={handleCopy}>
            {tr('Copy link')}
          </Button>
          <Button size="md" variant="outline" onClick={() => navigate(`/s/${ev.slug}`)}>
            {tr('Preview')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

type PublicEvent = {
  name: string;
  city: string;
  starts_at: string;
  total_minutes: number;
  shifts: Parameters<typeof toShift>[0][];
};

export const PublicGuestSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { slug } = useParams();
  const [ev, setEv] = React.useState<PublicEvent | null>(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    setEv(null);
    setError('');
    api<PublicEvent>(`/public/events/${encodeURIComponent(slug!)}`)
      .then((r) => { if (!cancelled) setEv(r); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [slug]);

  return (
    <PageTransition className="flex flex-col pb-10">
      <BrandHeader
        keepOnDesktop
        right={
          <>
            <span className="max-sm:hidden rounded-full bg-[#E3F5CE] px-3 py-1 text-[11px] font-bold text-[#00543B]">
              {tr('Public schedule')}
            </span>
            <LanguageSwitcher variant="compact" layoutId="lang-public" />
          </>
        }
        onLogoClick={() => navigate('/login')}
      />
      <main className="px-5 md:mx-auto md:w-full md:max-w-[880px] md:px-8 md:pb-12">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('SHIFT SCHEDULE')}
        </h1>
        {!ev && <p className="mt-3 text-[15px] font-medium text-[#52665D]">{error ? tr(error) : tr('Loading…')}</p>}
        {ev && (
          <>
            <p className="mt-1.5 text-[18px] font-bold text-[#102D24]">{ev.name}</p>
            <p className="text-[13px] font-medium text-[#52665D]">{fmtDate(ev.starts_at)}  ·  {ev.city}</p>

            <div className="mt-4 flex items-center justify-between rounded-[18px] bg-[#F3F8F0] px-4 py-3 border border-[#DDE8DF]">
              <span className="text-[13px] font-semibold text-[#102D24]">{tr('Total hours worked')}</span>
              <span className="text-[15px] font-bold text-[#00543B]">{fmtMinutes(ev.total_minutes)}</span>
            </div>

            <ScheduleBlocks shifts={ev.shifts.map((s) => toShift(s, { id: '', name: ev.name }))} />
          </>
        )}

        <div className="mt-8">
          <Button variant="outline" onClick={() => navigate('/login')}>
            {tr('Open Relay app')}
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrganizerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { me, accessRequests, joinRequests, signOut } = useApp();
  const pendingCount = joinRequests.length + accessRequests.filter((r) => r.status === 'Pending' && (r.role === 'coordinator' || me.role === 'admin')).length;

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
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">{tr('PROFILE')}</h1>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#00543B] text-[19px] font-bold text-white">
            {initials(me.name)}
          </div>
          <div className="min-w-0 break-words">
            <p className="text-[21px] font-bold tracking-[-0.02em] text-[#102D24]">{me.name}</p>
            <p className="text-[14px] font-medium text-[#52665D]">
              {tr('Organizer · {0}', me.email)}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {[
            {
              icon: 'how_to_reg',
              title: tr('Access requests'),
              desc: tr('People waiting for approval'),
              badge: pendingCount > 0 ? String(pendingCount) : undefined,
              to: '/organizer/access-requests',
            },
            {
              icon: 'badge',
              title: tr('Coordinators'),
              desc: tr('Manage assigned shifts'),
              to: '/organizer/coordinators',
            },
            {
              icon: 'fact_check',
              title: tr('Attendance & hours'),
              desc: tr('Export volunteer hours'),
              to: '/organizer/attendance',
            },
            {
              icon: 'public',
              title: tr('Public schedule'),
              desc: tr('Publish or share your event'),
              to: '/organizer/schedule/published',
            },
            {
              icon: 'settings',
              title: tr('Settings'),
              desc: tr('Notifications and alerts'),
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

        <LanguageSwitcher variant="card" layoutId="lang-org-profile" className="mt-6" />

        <AccountActions />
        <div className="mt-2.5 md:hidden">
          <Button variant="outline" onClick={signOut}>
            {tr('Sign out')}
          </Button>
        </div>
        </div>
      </main>
    </PageTransition>
  );
};

export const AccessRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { me, accessRequests, joinRequests, act } = useApp();
  // Organizer requests are for a platform admin to decide.
  const requests = accessRequests.filter((r) => r.role === 'coordinator' || me.role === 'admin');
  const letIn = (j: JoinRequest, approve: boolean) =>
    act(() => api(`/organizer/joins/${j.id}`, { body: { approve } }), approve ? tr('{0} is on the shift', j.name) : tr('Request declined'));
  const decide = async (id: string, approve: boolean) => {
    const ok = await act(() => api(`/staff/access_requests/${id}`, { body: { approve } }));
    if (ok) navigate(`/organizer/confirm/${approve ? 'approved' : 'declined'}`);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Access requests')} onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('ACCESS REQUESTS')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {tr('Check who they are before you approve')}
        </p>

        <h2 className="font-display mt-6 text-[18px] leading-none text-[#52665D]">{tr('TO JOIN AN EVENT')}</h2>
        <p className="mt-1 text-[12px] font-medium text-[#52665D]">
          {tr('You approve someone once per event. Emails are as typed at sign-up, nobody checked them.')}
        </p>
        <div className="mt-3 flex flex-col gap-3">
          {joinRequests.length === 0 && <p className="text-[13px] font-medium text-[#52665D]">{tr('Nobody is waiting.')}</p>}
          {joinRequests.map((j) => (
            <div key={j.id} data-testid="join-request" className="rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
              <p className="text-[16px] font-bold text-[#102D24]">{j.name}{j.age ? `, ${j.age}` : ''}</p>
              <p className="text-[13px] font-semibold text-[#00543B]">{j.shift.eventTitle}  ·  {shiftLine(j.shift)}</p>
              <p className="text-[13px] font-medium text-[#52665D]">{j.email}  ·  {j.asked}</p>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <Button size="sm" variant="primary" onClick={() => letIn(j, true)}>{tr('Approve')}</Button>
                <Button size="sm" variant="outline" onClick={() => letIn(j, false)}>{tr('Decline')}</Button>
              </div>
            </div>
          ))}
        </div>

        <h2 className="font-display mt-8 text-[18px] leading-none text-[#52665D]">{tr('TO WORK AS STAFF')}</h2>
        <div className="mt-3 flex flex-col gap-3">
          {requests.length === 0 && <Empty icon="inbox" title={tr('No requests yet')} />}
          {requests.map((req) => (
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
                  <p className="text-[13px] font-semibold text-[#00543B]">{req.role === 'coordinator' ? tr('Coordinator') : tr('Organizer')}  ·  {req.organization}</p>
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
                    onClick={() => decide(req.id, true)}
                  >
                    {tr('Approve')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => decide(req.id, false)}
                  >
                    {tr('Decline')}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Button variant="outline" onClick={() => navigate('/organizer/profile')}>
            {tr('Back to profile')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const ShiftTeamPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shifts, team } = useApp();
  const shift = shifts.find((s) => s.id === id)!;
  const [query, setQuery] = React.useState('');

  const members = team(shift.id).filter((m) => m.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Shift team')} onBack={() => navigate(`/organizer/shift/${shift.id}`)} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display break-words text-[36px] leading-none text-[#102D24]">
          {shift.role.toUpperCase()}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {shift.date}  ·  {shift.startTime} – {shift.endTime}
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('Find a volunteer')}
          className="mt-4 h-[48px] w-full rounded-full border border-[#CDDCCF] px-4 text-[14px] font-medium outline-none focus:border-2 focus:border-[#00543B]"
        />

        <div className="mt-4 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {members.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody here yet.')}</p>}
          {members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2 py-3.5">
              <button
                type="button"
                onClick={() => navigate(`/organizer/volunteer/${m.id}`)}
                className="min-w-0 flex-1 break-words text-left cursor-pointer"
              >
                <p className="text-[15px] font-bold text-[#102D24]">{m.name}</p>
                <p className="text-[12px] font-medium text-[#52665D]">{memberTimes(m)}</p>
              </button>
              {m.status !== 'Expected' && <StatusBadge tone={memberTone(m)}>{m.status}</StatusBadge>}
              <div className="flex basis-full flex-wrap items-center gap-2 md:basis-auto"><MarkButtons member={m} /></div>
            </div>
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          <div className="grid grid-cols-2 gap-2.5">
            <Button size="md" variant="primary" onClick={() => navigate(`/organizer/shift/${shift.id}/assign`)}>
              {tr('Add volunteer')}
            </Button>
            <Button size="md" variant="outline" onClick={() => navigate(`/organizer/shift/${shift.id}/replacement`)}>
              {tr('Find replacement')}
            </Button>
          </div>
          <Button size="md" variant="secondary" onClick={() => navigate(`/organizer/scan?shift=${shift.id}`)}>
            <span>{tr('Scan QR')}</span>
            <span className="hidden md:inline-flex rounded-full bg-[#E3F5CE] px-2 py-0.5 text-[10px] font-bold text-[#00543B]">
              {tr('Mobile only')}
            </span>
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};

export const OrgFindReplacementPage: React.FC = () => {
  const { id } = useParams();
  const { shifts } = useApp();
  const shift = shifts.find((s) => s.id === id)!;
  return (
    <ReplacementPage
      key={shift.id}
      shift={shift}
      back={`/organizer/shift/${shift.id}`}
      team={`/organizer/shift/${shift.id}/team`}
      scan={`/organizer/scan?shift=${shift.id}`}
    />
  );
};

export const OrgConfirmationPage: React.FC = () => {
  const { type = 'approved' } = useParams();
  const navigate = useNavigate();
  const { activeEvent, accessRequests, me } = useApp();
  const waiting = accessRequests.filter((r) => r.status === 'Pending' && (r.role === 'coordinator' || me.role === 'admin')).length;

  const configs: Record<
    string,
    { title: string; desc: string; label: string; value: string; cta: string; to: string }
  > = {
    approved: {
      title: tr('ACCESS APPROVED'),
      desc: tr('They get staff access the next time they sign in.'),
      label: tr('Access requests'),
      value: tr('{0} waiting', waiting),
      cta: tr('Back to requests'),
      to: '/organizer/access-requests',
    },
    declined: {
      title: tr('REQUEST DECLINED'),
      desc: tr('No staff access was granted.'),
      label: tr('Access requests'),
      value: tr('{0} waiting', waiting),
      cta: tr('Back to requests'),
      to: '/organizer/access-requests',
    },
    export: {
      title: tr('REPORT READY'),
      desc: tr('The file is in your downloads.'),
      label: tr('File'),
      value: activeEvent ? reportName(activeEvent) : '',
      cta: tr('Done'),
      to: '/organizer/attendance',
    },
    link: {
      title: tr('LINK COPIED'),
      desc: tr('Share your public schedule with the team.'),
      label: tr('Public schedule'),
      value: activeEvent?.title ?? '',
      cta: tr('Back to schedule'),
      to: '/organizer/schedule/published',
    },
  };
  const cfg = configs[type] ?? configs.approved;

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Confirmation')} onBack={() => navigate(cfg.to)} />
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
            <p className="text-[12px] font-semibold text-[#52665D]">{tr('Signed in as')}</p>
            <p className="text-[15px] font-bold text-[#102D24]">{me.name}</p>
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
  const { me, prefs, setPref, showToast } = useApp();

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Settings')} onBack={() => navigate('/organizer/profile')} />
      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[880px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8 md:my-2">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('NOTIFICATIONS')}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#52665D]">
          {tr('Organizer · {0}', me.name)}
        </p>

        <LanguageSwitcher variant="card" layoutId="lang-org-settings" className="mt-6" />

        <div className="mt-6 flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          <PushToggle />
          {prefs('organizer').map(({ topic, label, on }) => (
            <div key={label} className="flex items-center justify-between py-4">
              <span className="text-[15px] font-semibold text-[#102D24]">{tr(label)}</span>
              <Toggle
                checked={on}
                onChange={(val) => setPref(topic, val)}
                label={tr(label)}
              />
            </div>
          ))}
        </div>


        <div className="mt-auto pt-8">
          <Button
            variant="primary"
            onClick={() => {
              showToast(tr('Preferences saved'));
              navigate('/organizer/profile');
            }}
          >
            {tr('Save preferences')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
