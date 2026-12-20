import React from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { LANGUAGE_META } from '../../i18n/translations';
import { useI18n } from '../../i18n/I18nContext';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'card';
  layoutId?: string;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { lang, setLang, t } = useI18n();
  const activeIndex = Math.max(
    0,
    LANGUAGE_META.findIndex((item) => item.code === lang)
  );

  if (variant === 'card') {
    return (
      <div
        className={`rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-4 md:p-5 ${className}`}
      >
        <div className="mb-3.5 flex items-center gap-3">
          <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
            <Icon name="language" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">
              {t('lang.title')}
            </h2>
            <p className="mt-0.5 text-[12px] font-medium text-[#52665D]">
              {t('lang.subtitle')}
            </p>
          </div>
        </div>

        <div className="relative grid w-full grid-cols-3 rounded-full border border-[#DDE8DF] bg-white p-1">
          <div className="pointer-events-none absolute inset-1">
            <motion.div
              initial={false}
              animate={{ x: `${activeIndex * 100}%` }}
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              className="h-full w-1/3 rounded-full bg-[#00543B] shadow-xs"
            />
          </div>
          {LANGUAGE_META.map((item) => {
            const active = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code)}
                aria-pressed={active}
                className={`relative z-10 flex h-[40px] min-w-0 items-center justify-center rounded-full px-1.5 text-[12px] font-bold tracking-[-0.01em] transition-colors cursor-pointer select-none sm:text-[13px] ${
                  active
                    ? 'text-white'
                    : 'text-[#102D24] hover:text-[#00543B]'
                }`}
              >
                <span className="truncate">
                  {item.short} · {item.nativeName}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t('lang.shortLabel')}
      className={`relative inline-grid h-[36px] grid-cols-3 items-center rounded-full border border-[#DDE8DF]/70 bg-[#E3F5CE] p-[3px] ${className}`}
    >
      <div className="pointer-events-none absolute inset-[3px]">
        <motion.div
          initial={false}
          animate={{ x: `${activeIndex * 100}%` }}
          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          className="h-full w-1/3 rounded-full bg-[#00543B] shadow-xs"
        />
      </div>
      {LANGUAGE_META.map((item) => {
        const active = lang === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLang(item.code)}
            aria-pressed={active}
            className={`relative z-10 flex h-[30px] min-w-[34px] items-center justify-center rounded-full px-2.5 text-[11px] font-bold tracking-[0.02em] transition-colors cursor-pointer select-none ${
              active
                ? 'text-white'
                : 'text-[#102D24] hover:text-[#00543B]'
            }`}
          >
            <span>{item.short}</span>
          </button>
        );
      })}
    </div>
  );
};
