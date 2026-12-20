import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { useI18n } from '../../i18n/I18nContext';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/** To the page this was opened from, or to a fixed one when it was opened from a link. */
export const useBack = (fallback: string) => {
  const navigate = useNavigate();
  return () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(fallback));
};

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

const round = 'relative flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#102D24] bg-white text-[#102D24] cursor-pointer';

/** Phone header of the profile pages: the inbox and the way back, next to each other. */
export const ProfileHeader: React.FC<{ role: 'volunteer' | 'organizer' | 'coordinator' }> = ({ role }) => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { me, notifications } = useApp();
  return (
    <BrandHeader
      title={tr('PROFILE')}
      right={
        <>
          <button type="button" aria-label={tr('Inbox')} onClick={() => navigate(`/${role}/notifications`)} className={round}>
            <Icon name="notifications" size={21} />
            {notifications.some((n) => n.unread) && <span className="absolute right-[1px] top-0 h-[10px] w-[10px] rounded-full border-[1.5px] border-white bg-[#00543B]" />}
          </button>
          <button type="button" aria-label={t('common.back')} onClick={() => navigate(me.role === 'admin' ? '/admin' : `/${role}`)} className={round}>
            <Icon name="arrow_back" size={21} />
          </button>
        </>
      }
    />
  );
};

interface BrandHeaderProps {
  /** Shown in place of the logo, which belongs to the home pages. */
  title?: string;
  right?: React.ReactNode;
  showDot?: boolean;
  onLogoClick?: () => void;
  keepOnDesktop?: boolean;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({
  title,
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
    {title ? <h1 className="font-display min-w-0 truncate text-[34px] leading-none text-[#102D24]">{title}</h1> : <button
      type="button"
      onClick={onLogoClick}
      className="inline-flex items-baseline gap-1 cursor-pointer"
    >
      <span className="font-display font-logo text-[29px] leading-none text-[#102D24]">
        RELAY
      </span>
      {showDot && <span className="h-[7px] w-[7px] rounded-full bg-[#00543B]" />}
    </button>}
    <div className="flex shrink-0 items-center gap-2">{right}</div>
  </header>
);
