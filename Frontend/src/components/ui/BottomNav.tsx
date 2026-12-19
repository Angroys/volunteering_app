import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Icon } from './Icon';

type RoleNav = 'volunteer' | 'organizer' | 'coordinator';

interface NavItem {
  label: string;
  icon: string;
  to: string;
  match: string[];
}

const navConfigs: Record<RoleNav, NavItem[]> = {
  volunteer: [
    {
      label: 'Home',
      icon: 'home',
      to: '/volunteer',
      match: ['/volunteer', '/volunteer/event'],
    },
    {
      label: 'My Events',
      icon: 'event_available',
      to: '/volunteer/my-events',
      match: ['/volunteer/my-events', '/volunteer/qr', '/volunteer/split-shift', '/volunteer/help'],
    },
    {
      label: 'Profile',
      icon: 'person',
      to: '/volunteer/profile',
      match: ['/volunteer/profile', '/volunteer/friends', '/volunteer/certificates'],
    },
  ],
  organizer: [
    {
      label: 'Home',
      icon: 'home',
      to: '/organizer',
      match: [
        '/organizer',
        '/organizer/create-event',
        '/organizer/meeting-point',
        '/organizer/event',
        '/organizer/shifts',
        '/organizer/shift',
        '/organizer/coordinators',
        '/organizer/attendance',
        '/organizer/schedule',
        '/organizer/scan',
      ],
    },
    {
      label: 'Volunteers',
      icon: 'groups',
      to: '/organizer/volunteers',
      match: [
        '/organizer/volunteers',
        '/organizer/volunteer',
        '/organizer/import',
        '/organizer/auto-assign',
      ],
    },
    {
      label: 'Profile',
      icon: 'person',
      to: '/organizer/profile',
      match: ['/organizer/profile', '/organizer/access-requests', '/organizer/settings'],
    },
  ],
  coordinator: [
    {
      label: 'Home',
      icon: 'home',
      to: '/coordinator',
      match: [
        '/coordinator',
        '/coordinator/team',
        '/coordinator/replacement',
        '/coordinator/handover',
        '/coordinator/assigned-shift',
      ],
    },
    {
      label: 'Scan QR',
      icon: 'qr_code_scanner',
      to: '/coordinator/scan',
      match: ['/coordinator/scan'],
    },
    {
      label: 'Profile',
      icon: 'person',
      to: '/coordinator/profile',
      match: ['/coordinator/profile', '/coordinator/settings'],
    },
  ],
};

interface BottomNavProps {
  role: RoleNav;
}

export const BottomNav: React.FC<BottomNavProps> = ({ role }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const items = navConfigs[role];

  const getActiveIndex = () => {
    // Check non-home tabs first so nested routes match accurately
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (i === 0) continue;
      if (item.match.some((m) => pathname === m || pathname.startsWith(m + '/'))) {
        return i;
      }
    }
    return 0;
  };

  const activeIdx = getActiveIndex();

  return (
    <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 px-[15px] pt-3 safe-pb md:hidden">
      <div className="pointer-events-auto relative flex h-[68px] w-full items-center rounded-[34px] bg-[#E3F5CE] p-[6px] shadow-[0_10px_30px_-10px_rgba(16,45,36,0.22)]">
        {items.map((item, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className={`relative z-10 flex h-[56px] flex-1 flex-col items-center justify-center gap-[2px] rounded-[28px] transition-colors cursor-pointer select-none ${
                isActive ? 'text-[#00543B]' : 'text-[#102D24]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`bottom-nav-pill-${role}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 -z-10 rounded-[28px] bg-white shadow-xs"
                />
              )}
              <Icon name={item.icon} size={22} filled={isActive} />
              <span className="text-[12px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
