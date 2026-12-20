import React from 'react';
import { motion } from 'framer-motion';
import { tr } from '../../i18n/tr';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  activeColor?: 'ink' | 'white';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  activeColor = 'ink',
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`relative flex h-[52px] w-full items-center rounded-full bg-[#E3F5CE] p-[4px] ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`relative z-10 flex h-[44px] min-w-0 flex-1 items-center justify-center rounded-full text-[13px] font-bold tracking-[-0.02em] transition-colors cursor-pointer select-none ${
              active
                ? activeColor === 'ink'
                  ? 'text-white'
                  : 'text-[#00543B]'
                : activeColor === 'ink'
                ? 'text-[#102D24]'
                : 'text-[#52665D]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className={`absolute inset-0 -z-10 rounded-full ${
                  activeColor === 'ink' ? 'bg-[#102D24]' : 'bg-white shadow-xs'
                }`}
              />
            )}
            <span className="truncate px-1">{tr(option.label)}</span>
          </button>
        );
      })}
    </div>
  );
}
