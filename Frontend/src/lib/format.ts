// Event times are always shown in the event's own timezone, whatever the phone says.
const TZ = 'Europe/Chisinau';

const parts = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts }).formatToParts(new Date(iso)).map((p) => [p.type, p.value])
  );

export const fmtTime = (iso?: string | null) => {
  if (!iso) return '–';
  const p = parts(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
};

export const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Date not set';
  const p = parts(iso, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${p.weekday}, ${p.day} ${p.month}`;
};

export const fmtRange = (from?: string | null, to?: string | null) =>
  from ? `${fmtTime(from)} – ${fmtTime(to)}` : 'Time not set';

/** YYYY-MM-DD, for <input type="date"> */
export const isoDay = (iso?: string | null) => {
  const p = parts(iso ?? new Date().toISOString(), { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
};

export const fmtMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
};

export const fullName = (first?: string | null, last?: string | null) =>
  [first, last].filter(Boolean).join(' ') || 'Unnamed';

export const shortName = (first?: string | null, last?: string | null) =>
  first && last ? `${first} ${last[0]}.` : first || last || 'Unnamed';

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
    ? slots.map((s) => `${s.weekday < 0 ? 'Any day' : DAYS[s.weekday].slice(0, 3)} ${s.start} – ${s.end}`).join(', ')
    : raw
      ? `“${raw}” (needs review)`
      : 'Not given';
