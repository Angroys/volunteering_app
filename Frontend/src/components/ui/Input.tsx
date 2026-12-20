import React from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: string;
  rightIcon?: string;
  error?: string;
  authBorder?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  icon,
  rightIcon,
  error,
  authBorder = false,
  className = '',
  ...props
}) => (
  <div className="flex w-full flex-col gap-[6px]">
    {label && (
      <label className="text-[13px] font-semibold text-[#102D24]">{label}</label>
    )}
    <div
      className={`flex h-[52px] w-full items-center gap-3 rounded-[16px] bg-white px-4 transition-all ${
        error
          ? 'border border-[#B91C1C]'
          : authBorder
          ? 'border border-[#849BB5] focus-within:border-2 focus-within:border-[#00543B]'
          : 'border border-[#CDDCCF] focus-within:border-2 focus-within:border-[#00543B]'
      }`}
    >
      {icon && (
        <Icon
          name={icon}
          size={20}
          className={error ? 'text-[#B91C1C]' : 'text-[#52665D]'}
        />
      )}
      <input
        className={`w-full bg-transparent text-[15px] font-medium outline-none placeholder:text-[#52665D]/70 ${
          error ? 'text-[#B91C1C]' : 'text-[#102D24]'
        } ${className}`}
        {...props}
      />
      {rightIcon && (
        <Icon
          name={rightIcon}
          size={20}
          className={error ? 'text-[#B91C1C]' : 'text-[#52665D]'}
        />
      )}
    </div>
    {error && (
      <span className="text-[12px] font-medium text-[#B91C1C]">{error}</span>
    )}
  </div>
);

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative h-[31px] w-[55px] shrink-0 rounded-full p-[4px] transition-colors cursor-pointer ${
      checked ? 'bg-[#00543B]' : 'bg-[#DDE8DF]'
    }`}
  >
    <motion.span
      layout
      transition={{ type: 'spring', stiffness: 520, damping: 32 }}
      className={`block h-[23px] w-[23px] rounded-full bg-white shadow-sm ${
        checked ? 'ml-auto' : 'mr-auto'
      }`}
    />
  </button>
);

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
}

export const Select: React.FC<SelectProps> = ({ label, children, ...props }) => (
  <label className="flex w-full flex-col gap-[6px]">
    <span className="text-[13px] font-semibold text-[#102D24]">{label}</span>
    <select
      className="h-[52px] w-full rounded-[16px] border border-[#CDDCCF] bg-white px-4 text-[15px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
      {...props}
    >
      {children}
    </select>
  </label>
);
