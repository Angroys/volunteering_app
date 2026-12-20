import React from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useI18n } from '../../i18n/I18nContext';

export interface MapPinData {
  id: string;
  label: string;
  icon: string;
  color: string;
  x: number; // percent
  y: number; // percent
}

interface ChisinauMapProps {
  height?: number;
  pins?: MapPinData[];
  selectedPinId?: string;
  onSelectPin?: (id: string) => void;
  showCityPill?: boolean;
  showUserLocation?: boolean;
  editablePin?: { x: number; y: number };
  onMovePin?: (pos: { x: number; y: number }) => void;
  compact?: boolean;
}

export const ChisinauMap: React.FC<ChisinauMapProps> = ({
  height = 231,
  pins = [
    { id: 'valea-morilor', label: 'Valea Morilor', icon: 'eco', color: '#00543B', x: 23, y: 38 },
    { id: 'food-drive', label: 'Food drive', icon: 'shopping_cart', color: '#102D24', x: 78, y: 49 },
    { id: 'evening-park', label: 'Evening park', icon: 'nightlight', color: '#52665D', x: 55, y: 24 },
  ],
  selectedPinId,
  onSelectPin,
  showCityPill = true,
  showUserLocation = true,
  editablePin,
  onMovePin,
  compact = false,
}) => {
  const { t } = useI18n();
  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onMovePin) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(14, Math.min(86, ((e.clientY - rect.top) / rect.height) * 100));
    onMovePin({ x, y });
  };

  return (
    <div
      onClick={handleMapClick}
      className={`relative w-full overflow-hidden rounded-[24px] bg-[#F3F8F0] select-none ${
        onMovePin ? 'cursor-crosshair' : ''
      }`}
      style={{ height: `${height}px` }}
    >
      {/* Rotated street grid matching Figma Chișinău schematic map */}
      <div
        className="pointer-events-none absolute left-[-64px] top-[-137px] h-[460px] w-[520px]"
        style={{ transform: 'rotate(-19deg)' }}
      >
        {/* Vertical streets */}
        {Array.from({ length: 16 }).map((_, i) => (
          <div
            key={`v-${i}`}
            className="absolute top-0 h-[440px] w-[3px] bg-white"
            style={{ left: `${12 + i * 32}px` }}
          />
        ))}
        {/* Horizontal streets */}
        {Array.from({ length: 19 }).map((_, i) => (
          <div
            key={`h-${i}`}
            className={`absolute left-0 w-[520px] bg-white ${
              i % 3 === 0 ? 'h-[7px]' : 'h-[3px]'
            }`}
            style={{ top: `${i * 24}px` }}
          />
        ))}
        {/* Parks */}
        <div className="absolute left-[84px] top-[82px] h-[112px] w-[123px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[225px] top-[92px] h-[40px] w-[59px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[332px] top-[122px] h-[68px] w-[65px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[103px] top-[225px] h-[52px] w-[60px] rounded-[12px] bg-[#DCECD9]" />
        {/* Lake */}
        <div className="absolute left-[102px] top-[107px] h-[110px] w-[62px] rounded-[31px] bg-[#C9E4F4]" />
        {/* Boulevard */}
        <div className="absolute left-0 top-[145px] h-[7px] w-[510px] bg-white" />
      </div>

      {/* Labels */}
      <span
        className={`pointer-events-none absolute font-bold tracking-[-0.02em] text-[#102D24] ${
          compact ? 'left-[46%] top-[72%] text-[10px]' : 'left-[46%] top-[40%] text-[11px]'
        }`}
      >
        {t('map.centru')}
      </span>
      <span
        className={`pointer-events-none absolute font-semibold text-[#00543B] ${
          compact ? 'left-[3%] top-[80%] text-[10px]' : 'left-[3%] top-[59%] text-[10px]'
        }`}
      >
        {t('map.valeaMorilor')}
      </span>
      <span className="pointer-events-none absolute left-[48%] top-[6%] text-[10px] font-semibold text-[#52665D]/70">
        {t('map.cathedralPark')}
      </span>

      {/* Pulsing user dot */}
      {showUserLocation && (
        <div className="pointer-events-none absolute left-[62%] top-[66%] -translate-x-1/2 -translate-y-1/2">
          <span className="pulse-ring absolute inset-0 rounded-full bg-[#00543B]" />
          <span className="relative block h-[14px] w-[14px] rounded-full border-[3px] border-white bg-[#00543B] shadow-sm" />
        </div>
      )}

      {/* Event Pins */}
      {!editablePin &&
        pins.map((pin) => {
          const isSelected = selectedPinId === pin.id;
          return (
            <motion.button
              key={pin.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.06 }}
              animate={{ scale: isSelected ? 1.12 : 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin?.(pin.id);
              }}
              aria-label={pin.label}
              className="absolute flex h-[42px] w-[42px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-white shadow-[0_6px_16px_rgba(16,45,36,0.2)] cursor-pointer"
              style={{
                left: `${pin.x}%`,
                top: `${pin.y}%`,
                backgroundColor: pin.color,
              }}
            >
              <Icon name={pin.icon} size={20} />
            </motion.button>
          );
        })}

      {/* Editable meeting point pin */}
      {editablePin && (
        <motion.div
          animate={{ left: `${editablePin.x}%`, top: `${editablePin.y}%` }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-white bg-[#00543B] text-white shadow-[0_8px_22px_rgba(0,84,59,0.35)]"
          >
            <Icon name="location_on" size={24} filled />
          </motion.div>
        </motion.div>
      )}

      {/* Chișinău pill */}
      {showCityPill && (
        <div className="pointer-events-none absolute bottom-[12px] left-[12px] inline-flex h-[38px] items-center gap-[6px] rounded-full bg-white px-3.5 text-[#102D24] shadow-[0_4px_12px_rgba(16,45,36,0.08)]">
          <Icon name="location_on" size={18} />
          <span className="text-[13px] font-bold tracking-[-0.02em]">{t('common.chisinau')}</span>
        </div>
      )}
    </div>
  );
};
