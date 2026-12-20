import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useI18n } from '../../i18n/I18nContext';

interface TopBarProps {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  hideBack?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  onBack,
  right,
  hideBack = false,
}) => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const handleBack = () => {
    if (onBack) onBack();
    else navigate(-1);
  };

  return (
    <header className="sticky top-0 z-30 mb-2 flex h-[64px] w-full items-center justify-between bg-white/95 px-5 backdrop-blur-sm safe-pt md:mx-auto md:mb-0 md:h-[76px] md:max-w-[1080px] md:bg-transparent md:px-8 md:backdrop-blur-none">
      <div className="flex w-[44px] items-center justify-start">
        {!hideBack && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={handleBack}
            aria-label={t('common.back')}
            className="flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] hover:bg-[#E3F5CE]/40 transition-colors cursor-pointer"
          >
            <Icon name="arrow_back" size={21} />
          </motion.button>
        )}
      </div>
      <h1 className="truncate px-2 text-center text-[15px] font-bold tracking-[-0.02em] text-[#102D24] md:text-[16px]">
        {title}
      </h1>
      <div className="flex min-w-[44px] items-center justify-end">{right}</div>
    </header>
  );
};

interface BrandHeaderProps {
  right?: React.ReactNode;
  showDot?: boolean;
  onLogoClick?: () => void;
  keepOnDesktop?: boolean;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({
  right,
  showDot = false,
  onLogoClick,
  keepOnDesktop = false,
}) => (
  <header
    className={`sticky top-0 z-30 flex h-[66px] w-full items-center justify-between bg-white/95 px-5 backdrop-blur-sm safe-pt ${
      keepOnDesktop
        ? 'md:mx-auto md:h-[80px] md:max-w-[1040px] md:bg-transparent md:px-8 md:backdrop-blur-none'
        : 'md:hidden'
    }`}
  >
    <button
      type="button"
      onClick={onLogoClick}
      className="inline-flex items-baseline gap-1 cursor-pointer"
    >
      <span className="font-display font-logo text-[29px] leading-none text-[#102D24]">
        RELAY
      </span>
      {showDot && <span className="h-[7px] w-[7px] rounded-full bg-[#00543B]" />}
    </button>
    <div className="flex items-center gap-2">{right}</div>
  </header>
);
