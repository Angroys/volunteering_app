import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useI18n } from '../../i18n/I18nContext';

interface QRScannerViewProps {
  onScan: () => void;
  label?: string;
}

export const QRScannerView: React.FC<QRScannerViewProps> = ({
  onScan,
  label,
}) => {
  const { t } = useI18n();
  const displayLabel = label ?? t('scan.defaultLabel');
  const [torch, setTorch] = useState(false);
  const [locking, setLocking] = useState(false);

  const handleTap = () => {
    if (locking) return;
    setLocking(true);
    setTimeout(() => {
      setLocking(false);
      onScan();
    }, 360);
  };

  return (
    <motion.div
      whileTap={{ scale: 0.985 }}
      onClick={handleTap}
      className="relative h-[340px] w-full overflow-hidden rounded-[26px] bg-[#102D24] cursor-pointer select-none"
    >
      {/* Dimmed camera feed simulation using real event photo */}
      <img
        src="/images/valea-morilor.png"
        alt="Camera preview"
        className={`h-full w-full object-cover transition-all duration-300 ${
          torch ? 'brightness-110 saturate-110 blur-[1px]' : 'brightness-50 blur-[2px]'
        }`}
      />
      <div className="pointer-events-none absolute inset-0 bg-[#102D24]/30" />

      {/* Center Reticle */}
      <motion.div
        animate={{ scale: locking ? 0.9 : 1 }}
        transition={{ type: 'spring', stiffness: 450, damping: 26 }}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2"
      >
        {/* 4 Corners */}
        <span
          className={`absolute left-0 top-0 h-[34px] w-[34px] rounded-tl-[10px] border-l-[4px] border-t-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute right-0 top-0 h-[34px] w-[34px] rounded-tr-[10px] border-r-[4px] border-t-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute bottom-0 left-0 h-[34px] w-[34px] rounded-bl-[10px] border-b-[4px] border-l-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />
        <span
          className={`absolute bottom-0 right-0 h-[34px] w-[34px] rounded-br-[10px] border-b-[4px] border-r-[4px] transition-colors ${
            locking ? 'border-[#E3F5CE]' : 'border-white'
          }`}
        />

        {/* Animated Scan Laser Line */}
        <motion.div
          animate={{ y: [12, 204, 12] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-x-3 h-[3px] rounded-full bg-[#E3F5CE] shadow-[0_0_16px_4px_rgba(227,245,206,0.75)]"
        />
      </motion.div>

      {/* Hint badge */}
      <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
        <span className="rounded-full bg-[#102D24]/70 px-3.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm">
          {locking ? t('scan.reading') : displayLabel}
        </span>
      </div>

      {/* Flashlight toggle button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={(e) => {
          e.stopPropagation();
          setTorch((prev) => !prev);
        }}
        aria-label={t('scan.torchAria')}
        className={`absolute bottom-4 left-1/2 flex h-[48px] w-[48px] -translate-x-1/2 items-center justify-center rounded-full backdrop-blur-md transition-colors cursor-pointer ${
          torch
            ? 'bg-[#E3F5CE] text-[#00543B] shadow-[0_0_20px_rgba(227,245,206,0.7)]'
            : 'bg-white/20 text-white border border-white/40'
        }`}
      >
        <Icon name={torch ? 'flashlight_on' : 'flashlight_off'} size={22} />
      </motion.button>
    </motion.div>
  );
};
