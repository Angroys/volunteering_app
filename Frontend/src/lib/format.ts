import { tr, trLanguage } from '../i18n/tr';

// Event times are always shown in the event's own timezone, whatever the phone says.
const TZ = 'Europe/Chisinau';

const parts = (iso: string, opts: Intl.DateTimeFormatOptions, locale = 'en-GB') =>
  Object.fromEntries(
    new Intl.DateTimeFormat(locale, { timeZone: TZ, ...opts }).formatToParts(new Date(iso)).map((p) => [p.type, p.value])
  );

export const fmtTime = (iso?: string | null) => {
  if (!iso) return '–';
  const p = parts(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
};

export const fmtDate = (iso?: string | null) => {
  if (!iso) return tr('Date not set');
  const p = parts(iso, { weekday: 'short', day: 'numeric', month: 'short' }, { en: 'en-GB', ru: 'ru-RU', ro: 'ro-RO' }[trLanguage()]);
  return `${p.weekday}, ${p.day} ${p.month}`;
};

export const fmtRange = (from?: string | null, to?: string | null) =>
  from ? `${fmtTime(from)} – ${fmtTime(to)}` : tr('Time not set');

/** YYYY-MM-DD, for <input type="date"> */
export const isoDay = (iso?: string | null) => {
  const p = parts(iso ?? new Date().toISOString(), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
};

export const fmtMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? tr('{0} h {1} min', h, String(m).padStart(2, '0')) : tr('{0} h', h);
};

export const fullName = (first?: string | null, last?: string | null) =>
  [first, last].filter(Boolean).join(' ') || tr('Unnamed');

export const shortName = (first?: string | null, last?: string | null) =>
  first && last ? `${first} ${last[0]}.` : first || last || tr('Unnamed');

export const initials = (name: string) =>
  name.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface Slot {
  weekday: number; // 0 = Monday … 6 = Sunday, -1 = any day
  start: string;
  end: string;
}

export const fmtAvailability = (slots: Slot[], raw?: string | null) =>
  slots.length
    ? slots.map((s) => `${s.weekday < 0 ? tr('Any day') : tr(DAYS[s.weekday].slice(0, 3))} ${s.start} – ${s.end}`).join(', ')
    : raw
      ? tr('“{0}” (needs review)', raw)
      : tr('Not given');
