import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useApp } from '../../store/AppContext';
import { getInitials } from '../../utils/notifications';

export type ShellRole = 'volunteer' | 'organizer' | 'coordinator' | 'admin';

interface SidebarItem {
  label: string;
  icon: string;
  to: string;
  match?: string[];
  exact?: boolean;
  badgeCount?: number;
  mobileOnly?: boolean;
}

interface DesktopSidebarProps {
  role: ShellRole;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({ role }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { profiles, notifications, activeEventId, swapRequests } = useApp();

  const volUnread = notifications.filter((n) => n.audience === 'volunteer' && !n.read).length;
  const coordUnread = notifications.filter((n) => n.audience === 'coordinator' && !n.read).length;
  const incomingSwaps = swapRequests.filter((s) => s.status === 'Pending' && s.fromVolunteerName !== profiles.volunteer.name).length;

  const sidebarItems: Record<ShellRole, SidebarItem[]> = {
    volunteer: [
      { label: 'Home', icon: 'home', to: '/volunteer', exact: true, match: ['/volunteer/event'] },
      { label: 'My Events', icon: 'event_available', to: '/volunteer/my-events', match: ['/volunteer/qr', '/volunteer/split-shift', '/volunteer/help'] },
      { label: 'Swap Shift', icon: 'swap_horiz', to: '/volunteer/swap-shift', badgeCount: incomingSwaps || undefined },
      { label: 'Inbox', icon: 'notifications', to: '/volunteer/notifications', match: ['/volunteer/chat'], badgeCount: volUnread || undefined },
      { label: 'Friends', icon: 'group', to: '/volunteer/friends' },
      { label: 'Certificates', icon: 'workspace_premium', to: '/volunteer/certificates' },
      { label: 'Profile', icon: 'person', to: '/volunteer/profile', match: ['/volunteer/profile/edit'] },
    ],
    organizer: [
      { label: 'My Events', icon: 'home', to: '/organizer', exact: true, match: ['/organizer/create-event', '/organizer/meeting-point'] },
      { label: 'Event Dashboard', icon: 'dashboard', to: `/organizer/event/${activeEventId}`, match: ['/organizer/event'] },
      { label: 'Shifts', icon: 'schedule', to: '/organizer/shifts', match: ['/organizer/shift'] },
      { label: 'Volunteers', icon: 'groups', to: '/organizer/volunteers', match: ['/organizer/volunteer'] },
      { label: 'Coordinators', icon: 'badge', to: '/organizer/coordinators' },
      { label: 'Attendance & Hours', icon: 'fact_check', to: '/organizer/attendance' },
      { label: 'Public Schedule', icon: 'public', to: '/organizer/schedule' },
      { label: 'Import CSV', icon: 'upload_file', to: '/organizer/import' },
      { label: 'Auto-assign', icon: 'auto_awesome', to: '/organizer/auto-assign' },
      { label: 'Access Requests', icon: 'how_to_reg', to: '/organizer/access-requests' },
      { label: 'Profile', icon: 'person', to: '/organizer/profile', match: ['/organizer/settings', '/organizer/profile/edit'] },
    ],
    coordinator: [
      { label: 'Current Shift', icon: 'home', to: '/coordinator', exact: true, match: ['/coordinator/assigned-shift'] },
      { label: 'Team Attendance', icon: 'groups', to: '/coordinator/team' },
      { label: 'Shift Handover', icon: 'swap_horiz', to: '/coordinator/handover' },
      { label: 'Find Replacement', icon: 'person_search', to: '/coordinator/replacement' },
      { label: 'Messages', icon: 'chat_bubble', to: '/coordinator/chat/artiom', match: ['/coordinator/chat'], badgeCount: coordUnread || undefined },
      { label: 'Scan QR', icon: 'qr_code_scanner', to: '/coordinator/scan', match: ['/coordinator/scan'], mobileOnly: true },
      { label: 'Profile', icon: 'person', to: '/coordinator/profile', match: ['/coordinator/settings', '/coordinator/profile/edit'] },
    ],
    admin: [
      { label: 'Organizer Requests', icon: 'verified_user', to: '/admin', match: ['/admin/request'] },
    ],
  };

  const profileData = profiles[role];
  const roleMeta: Record<ShellRole, { label: string; sub: string; bg: string }> = {
    volunteer: {
      label: 'VOLUNTEER',
      sub: `Volunteer · ${profileData.city}${profileData.age ? ` · ${profileData.age}y` : ''}`,
      bg: 'bg-[#102D24]',
    },
    organizer: {
      label: 'ORGANIZER',
      sub: profileData.organization ?? 'Lead organizer',
      bg: 'bg-[#00543B]',
    },
    coordinator: {
      label: 'COORDINATOR',
      sub: profileData.organization ?? 'Logistics coordinator',
      bg: 'bg-[#102D24]',
    },
    admin: {
      label: 'PLATFORM ADMIN',
      sub: profileData.organization ?? 'Relay Governance',
      bg: 'bg-[#00543B]',
    },
  };

  const items = sidebarItems[role];
  const meta = roleMeta[role];

  const isItemActive = (item: SidebarItem) => {
    if (item.exact) {
      if (pathname === item.to) return true;
      return Boolean(item.match?.some((m) => pathname.startsWith(m)));
    }
    if (pathname === item.to || pathname.startsWith(item.to + '/')) return true;
    return Boolean(item.match?.some((m) => pathname === m || pathname.startsWith(m + '/')));
  };

  return (
    <aside className="hidden md:flex md:w-[256px] lg:w-[276px] md:shrink-0 md:flex-col md:sticky md:top-0 md:h-[100dvh] border-r border-[#DDE8DF] bg-[#F3F8F0] px-4 py-6">
      {/* Brand + Role Pill */}
      <div className="mb-6 flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => navigate(items[0].to)}
          className="inline-flex items-baseline gap-1 cursor-pointer"
        >
          <span className="font-display text-[30px] leading-none text-[#102D24]">
            RELAY
          </span>
          <span className="h-[7px] w-[7px] rounded-full bg-[#00543B]" />
        </button>
        <span className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#00543B]">
          {meta.label}
        </span>
      </div>

      {/* Navigation Links */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto no-scrollbar pr-0.5">
        {items.map((item) => {
          const active = isItemActive(item);
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.to)}
              className={`relative z-10 flex h-[44px] w-full items-center gap-3 rounded-full px-3.5 text-left text-[14px] font-semibold transition-colors cursor-pointer select-none ${
                active ? 'text-[#00543B] font-bold' : 'text-[#52665D] hover:text-[#102D24] hover:bg-white/55'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="desktop-sidebar-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_4px_14px_rgba(16,45,36,0.06)] border border-[#DDE8DF]/70"
                />
              )}
              <Icon name={item.icon} size={20} filled={active} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.badgeCount && item.badgeCount > 0 && (
                <span className="flex h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#00543B] px-1.5 text-[10px] font-bold text-white">
                  {item.badgeCount}
                </span>
              )}
              {item.mobileOnly && (
                <span className="shrink-0 rounded-full bg-[#DDE8DF]/80 px-2 py-0.5 text-[10px] font-bold text-[#52665D]">
                  Mobile
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom User Card + Sign Out */}
      <div className="mt-4 border-t border-[#DDE8DF] pt-4">
        <button
          type="button"
          onClick={() => navigate(role === 'admin' ? '/admin' : `/${role}/profile`)}
          className="flex w-full items-center gap-3 rounded-[18px] bg-white p-3 border border-[#DDE8DF] text-left cursor-pointer"
        >
          <div
            className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white ${meta.bg}`}
          >
            {getInitials(profileData.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-[#102D24]">
              {profileData.name}
            </p>
            <p className="truncate text-[11px] font-medium text-[#52665D]">
              {meta.sub}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-2.5 flex h-[40px] w-full items-center justify-center gap-2 rounded-full border border-[#DDE8DF] bg-white/80 text-[13px] font-bold text-[#102D24] hover:bg-white hover:border-[#102D24] transition-colors cursor-pointer"
        >
          <Icon name="logout" size={17} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
};
