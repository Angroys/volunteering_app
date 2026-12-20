import React from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'disabled' | 'lime' | 'danger';
type ButtonSize = 'lg' | 'md' | 'sm';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-[#00543B] text-white hover:bg-[#004531]',
  secondary: 'bg-white text-[#00543B] border-[1.5px] border-[#00543B]',
  outline: 'bg-white text-[#102D24] border border-[#102D24]',
  disabled: 'bg-[#F3F8F0] text-[#52665D] border-[1.5px] border-[#DDE8DF] cursor-not-allowed',
  lime: 'bg-[#E3F5CE] text-[#102D24]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]',
};

const sizeClasses: Record<ButtonSize, string> = {
  lg: 'min-h-[54px] px-6 py-1.5 leading-tight text-[16px]',
  md: 'min-h-[50px] px-5 py-1.5 leading-tight text-[15px]',
  sm: 'min-h-10 px-4 py-1.5 leading-tight text-[13px]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'lg',
  fullWidth = true,
  className = '',
  disabled,
  children,
  ...props
}) => {
  const effectiveVariant = disabled ? 'disabled' : variant;
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 520, damping: 32 }}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold tracking-[-0.02em] transition-colors cursor-pointer select-none ${
        fullWidth ? 'w-full' : ''
      } ${sizeClasses[size]} ${variantClasses[effectiveVariant]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
};
