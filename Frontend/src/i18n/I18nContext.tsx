import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppNotification,
  AvailabilitySlot,
  CertificateItem,
  ChatMessage,
  EventItem,
  OrganizerAdminRequest,
  ShiftItem,
} from '../data/mockData';
import { interpolate, Language, TRANSLATIONS, TranslationKey } from './translations';
import { setTrLanguage } from './tr';
import {
  formatAvailabilityLocalized,
  localizeAdminRequest,
  localizeAvailabilityReview,
  localizeCandidate,
  localizeCertificate,
  localizeCoordinatorAssignment,
  localizeEvent,
  localizeFriendEvent,
  localizeNotification,
  localizeSeedMessage,
  localizeShift,
  translateDay,
  translatePrefKey,
  translateShiftRole,
  translateStatus,
  translateUserRole,
} from './dataLocalization';

const LANG_STORAGE_KEY = 'relay-language-v1';
/** False on a browser where nobody has picked a language yet. */
export const hasChosenLanguage = () => !!localStorage.getItem(LANG_STORAGE_KEY);

export interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  translateStatus: (status: string) => string;
  translateDay: (day: string) => string;
  translateShiftRole: (role: string) => string;
  translateUserRole: (role: string) => string;
  translatePrefKey: (key: string) => string;
  formatAvailability: (slots: AvailabilitySlot[] | undefined) => string;
  localizeEvent: (ev: EventItem) => EventItem;
  localizeShift: (s: ShiftItem) => ShiftItem;
  localizeCertificate: (c: CertificateItem) => CertificateItem;
  localizeAdminRequest: (r: OrganizerAdminRequest) => OrganizerAdminRequest;
  localizeNotification: (n: AppNotification) => AppNotification;
  localizeAvailabilityReview: <T extends { id: string; note: string; defaultDay: string }>(r: T) => T;
  localizeCandidate: <T extends { id: string; info: string; freeUntil: string; tag: string }>(c: T) => T;
  localizeCoordinatorAssignment: (assignment: string) => string;
  localizeFriendEvent: (text: string) => string;
  localizeSeedMessage: (msg: ChatMessage) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ru' || saved === 'ro') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  setTrLanguage(lang); // before any child renders

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      const dict = TRANSLATIONS[lang];
      const template = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      return interpolate(template, params);
    },
    [lang]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('app.title');
  }, [lang, t]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t,
      translateStatus: (status) => translateStatus(status, lang),
      translateDay: (day) => translateDay(day, lang),
      translateShiftRole: (role) => translateShiftRole(role, lang),
      translateUserRole: (role) => translateUserRole(role, lang),
      translatePrefKey: (key) => translatePrefKey(key, lang),
      formatAvailability: (slots) => formatAvailabilityLocalized(slots, lang),
      localizeEvent: (ev) => localizeEvent(ev, lang),
      localizeShift: (s) => localizeShift(s, lang),
      localizeCertificate: (c) => localizeCertificate(c, lang),
      localizeAdminRequest: (r) => localizeAdminRequest(r, lang),
      localizeNotification: (n) => localizeNotification(n, lang),
      localizeAvailabilityReview: (r) => localizeAvailabilityReview(r, lang),
      localizeCandidate: (c) => localizeCandidate(c, lang),
      localizeCoordinatorAssignment: (assignment) => localizeCoordinatorAssignment(assignment, lang),
      localizeFriendEvent: (text) => localizeFriendEvent(text, lang),
      localizeSeedMessage: (msg) => localizeSeedMessage(msg, lang),
    }),
    [lang, setLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
