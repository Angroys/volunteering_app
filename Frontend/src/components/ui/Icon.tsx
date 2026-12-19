import React from 'react';

interface IconProps {
  name: string;
  className?: string;
  size?: number;
  filled?: boolean;
}

export const Icon: React.FC<IconProps> = ({
  name,
  className = '',
  size = 22,
  filled = false,
}) => (
  <span
    aria-hidden="true"
    className={`material-symbols-rounded ${filled ? 'filled' : ''} ${className}`}
    style={{ fontSize: `${size}px` }}
  >
    {name}
  </span>
);
