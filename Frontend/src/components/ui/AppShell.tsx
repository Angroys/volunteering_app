import React from 'react';
import { useLocation } from 'react-router-dom';
import { DesktopSidebar, type ShellRole } from './DesktopSidebar';
import { AdminViewBar, showsViewBar } from './AdminViewBar';
import { useApp } from '../../store/AppContext';

interface AppShellProps {
  children: React.ReactNode;
}

const getShellRole = (pathname: string): ShellRole | null => {
  if (pathname.startsWith('/volunteer')) return 'volunteer';
  if (pathname.startsWith('/organizer')) return 'organizer';
  if (pathname.startsWith('/coordinator')) return 'coordinator';
  if (pathname.startsWith('/admin')) return 'admin';
  return null;
};

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { pathname } = useLocation();
  const { status, me } = useApp();
  const shellRole = status === 'ready' ? getShellRole(pathname) : null;

  if (!shellRole) {
    // Auth & Public Guest Schedule: mobile column on <768px, full-bleed canvas on md+
    return (
      <div className="min-h-[100dvh] w-full bg-white md:bg-[#F3F8F0]">
        <div className="relative mx-auto min-h-[100dvh] w-full max-w-[430px] bg-white overflow-x-clip md:max-w-none md:bg-transparent">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-white md:flex md:bg-[#F3F8F0]/60">
      <DesktopSidebar role={shellRole} />
      <div className="relative mx-auto min-h-[100dvh] w-full max-w-[430px] bg-white overflow-x-clip md:mx-0 md:max-w-none md:flex-1 md:min-w-0 md:bg-transparent">
        {showsViewBar(me.role, shellRole) && <AdminViewBar role={shellRole} />}
        {children}
      </div>
    </div>
  );
};
