import React from 'react';
import { Icon } from './Icon';

export const Empty: React.FC<{ icon?: string; title: string; children?: React.ReactNode }> = ({
  icon = 'event_busy', title, children,
}) => (
  <div className="flex flex-col items-center gap-2 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] px-6 py-9 text-center">
    <Icon name={icon} size={28} className="text-[#00543B]" />
    <p className="text-[16px] font-bold text-[#102D24]">{title}</p>
    {children && <div className="text-[13px] font-medium text-[#52665D]">{children}</div>}
  </div>
);

/** For screens whose feature has no backend yet. */
export const NotConnected: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="my-4 flex items-start gap-3 rounded-[18px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
    <Icon name="construction" size={20} className="shrink-0 text-[#00543B]" />
    <p className="text-[13px] font-medium text-[#52665D]">{children}</p>
  </div>
);
