import React from 'react';
import { tr } from '../../i18n/tr';

type BadgeTone =
  | 'confirmed'
  | 'checked-in'
  | 'checked-out'
  | 'pending'
  | 'restricted'
  | 'error'
  | 'lime'
  | 'outline';

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  confirmed: 'bg-[#E3F5CE] text-[#00543B]',
  'checked-in': 'bg-[#00543B] text-white',
  'checked-out': 'bg-[#F3F8F0] text-[#52665D]',
  pending: 'bg-[#F3F8F0] text-[#102D24]',
  restricted: 'bg-[#102D24] text-white',
  error: 'bg-[#FEF2F2] text-[#B91C1C]',
  lime: 'bg-[#E3F5CE] text-[#102D24]',
  outline: 'bg-white text-[#00543B] border border-[#DDE8DF]',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'confirmed',
  children,
  className = '',
}) => (
  <span
    className={`inline-flex items-center justify-center rounded-full px-3 py-[5px] text-[12px] font-bold leading-none whitespace-nowrap ${toneClasses[tone]} ${className}`}
  >
    {typeof children === 'string' ? tr(children) : children}
  </span>
);
