import { tr } from '../../i18n/tr';
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './Icon';
import { useI18n } from '../../i18n/I18nContext';

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  children,
  className = '',
}) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    className={`min-h-[100dvh] w-full bg-white md:bg-transparent ${className}`}
  >
    {children}
  </motion.div>
);

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  children,
}) => {
  const { t } = useI18n();
  return (
  <AnimatePresence>
    {open && (
      <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#102D24]/45 backdrop-blur-[2px]"
        />
        <motion.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 36 }}
          className="relative z-10 w-full max-w-[430px] max-h-[86dvh] overflow-y-auto rounded-t-[28px] bg-white px-5 pt-3 pb-7 shadow-2xl safe-pb md:max-w-[480px] md:rounded-[28px] md:p-7 md:border md:border-[#DDE8DF]"
        >
          <div className="mx-auto mb-4 h-[4px] w-[42px] rounded-full bg-[#DDE8DF] md:hidden" />
          {title && (
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[24px] leading-none text-[#102D24]">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[#102D24] cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
          )}
          {children}
        </motion.div>
      </div>
    )}
  </AnimatePresence>
  );
};

interface ToastProps {
  message: string | null;
  failed?: boolean;
}

export const Toast: React.FC<ToastProps> = ({ message, failed = false }) => (
  <AnimatePresence>
    {message && (
      <motion.div
        initial={{ opacity: 0, y: -18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -16, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
        className="pointer-events-none fixed left-1/2 top-4 z-[70] w-[calc(100%-32px)] max-w-[390px] -translate-x-1/2 md:left-auto md:right-6 md:top-6 md:max-w-[360px] md:translate-x-0"
      >
        <div className="flex items-center gap-2.5 rounded-[22px] bg-[#102D24] px-4 py-3 text-[13px] font-semibold text-white shadow-[0_12px_28px_rgba(16,45,36,0.28)]">
          <Icon name={failed ? 'info' : 'check_circle'} size={18} className={`shrink-0 ${failed ? 'text-[#FECACA]' : 'text-[#E3F5CE]'}`} filled />
          <span className="min-w-0 break-words leading-snug">{tr(message)}</span>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);
