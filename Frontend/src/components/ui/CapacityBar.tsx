import React from 'react';
import { motion } from 'framer-motion';
import { useI18n } from '../../i18n/I18nContext';

interface CapacityBarProps {
  current: number;
  min?: number;
  max: number;
  showLabels?: boolean;
  height?: 'sm' | 'md';
  className?: string;
}

export const CapacityBar: React.FC<CapacityBarProps> = ({
  current,
  min,
  max,
  showLabels = false,
  height = 'sm',
  className = '',
}) => {
  const { t } = useI18n();
  const fillPct = Math.min(100, Math.max(0, (current / Math.max(1, max)) * 100));
  const minPct = min ? Math.min(100, Math.max(0, (min / Math.max(1, max)) * 100)) : null;

  return (
    <div className={`w-full ${className}`}>
      <div className={`relative w-full ${height === 'md' ? 'h-[17px] flex items-center' : 'h-[4px]'}`}>
        <div
          className={`w-full overflow-hidden rounded-full bg-[#DDE8DF] ${
            height === 'md' ? 'h-[7px]' : 'h-[4px]'
          }`}
        >
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${fillPct}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 28 }}
            className="h-full rounded-full bg-[#00543B]"
          />
        </div>
        {minPct !== null && height === 'md' && (
          <div
            className="absolute top-0 h-[17px] w-[2px] -translate-x-1/2 rounded-full bg-[#102D24]"
            style={{ left: `${minPct}%` }}
          />
        )}
      </div>
      {showLabels && min !== undefined && (
        <div className="relative mt-[6px] h-[16px] w-full text-[12px] font-semibold text-[#102D24]">
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${Math.min(82, Math.max(12, minPct ?? 50))}%` }}
          >
            {t('common.min', { n: min })}
          </span>
          <span className="absolute right-0 whitespace-nowrap">{t('common.max', { n: max })}</span>
        </div>
      )}
    </div>
  );
};
