import { PHRASES } from './phrases';
import { Language, TRANSLATIONS, TranslationKey } from './translations';

// Looks a text up by its English wording. Works outside components too, so the
// app tree is remounted when the language changes (see App.tsx).
let current: Language = 'en';
export const setTrLanguage = (lang: Language) => { current = lang; };
export const trLanguage = () => current;

const keyOf = new Map<string, TranslationKey>();
for (const [key, text] of Object.entries(TRANSLATIONS.en)) {
  if (!keyOf.has(text)) keyOf.set(text, key as TranslationKey);
}

const lookup = (text: string) => {
  if (current === 'en') return text;
  const own = PHRASES[text];
  if (own) return own[current === 'ru' ? 0 : 1];
  const key = keyOf.get(text);
  if (key) return TRANSLATIONS[current][key];
  // Server messages are keyed in lower case, but toasts capitalize them first.
  const lower = PHRASES[text.charAt(0).toLowerCase() + text.slice(1)];
  if (lower) return lower[current === 'ru' ? 0 : 1];
  // "this shift is full (3/3)" is kept as "this shift is full ({0}/{1})".
  const numbers: string[] = [];
  const pattern = text.replace(/\d+/g, (n) => `{${numbers.push(n) - 1}}`);
  const counted = numbers.length ? PHRASES[pattern] ?? PHRASES[pattern.charAt(0).toLowerCase() + pattern.slice(1)] : undefined;
  return counted ? counted[current === 'ru' ? 0 : 1].replace(/\{(\d)\}/g, (_, i) => numbers[Number(i)]) : text;
};

/** tr('{0} of {1} here', 3, 8). Text without a translation comes back as it is. */
export const tr = (text: string, ...args: unknown[]): string =>
  lookup(text).replace(/\{(\d)\}/g, (_, i) => {
    const v = args[Number(i)];
    return v === null || v === undefined || typeof v === 'boolean' ? '' : String(v);
  });
