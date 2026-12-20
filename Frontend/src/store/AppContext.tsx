import { useI18n } from '../i18n/I18nContext';
import { tr } from '../i18n/tr';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, ApiError, imageUrl } from '../lib/api';
import { dispatchBrowserNotification } from '../utils/notifications';
import { supabase } from '../lib/supabase';
import {
  fmtAvailability, fmtDate, fmtRange, fmtTime, fullName, isoDay, shortName, type Slot,
} from '../lib/format';
import type {
  AccessRequest, ChatMessage, CoordinatorRecord, EventItem, Me, MyAssignment, NotificationItem,
  ShiftItem, SwapRecord, TeamMember, TeamStatus, UserRole, VolunteerRecord,
} from '../data/types';

const POLL_MS = 30_000;
const DEFAULT_PHOTO = '/images/valea-morilor.png';
export const RANK: Record<UserRole, number> = { volunteer: 0, coordinator: 1, organizer: 2, admin: 3 };

/* ---- What the API returns -------------------------------------------- */

interface ApiShift {
  id: string; room: string | null; task: string | null; description: string | null;
  starts_at: string | null; ends_at: string | null; min: number; max: number | null;
  allow_split: boolean; coordinator_id: string | null; coordinator: string | null; volunteers: string[];
}
interface ApiEvent {
  id: string; slug: string; name: string; description: string | null; starts_at: string; ends_at: string;
  city: string; street: string | null; landmark: string | null; address: string | null; image: string | null;
  min_age: number | null; map_x: number; map_y: number; published_at: string | null; shifts: ApiShift[];
}
interface ApiAssignment {
  shift_id: string; status: 'planned' | 'present' | 'late' | 'absent' | 'may_have_left';
  confirmed_at: string | null; checked_in_at: string | null; checked_out_at: string | null; minutes_worked: number;
}
type ApiRoster = ApiAssignment & { volunteer_id: string; first_name: string | null; last_name: string | null };
interface ApiVolunteer {
  id: string; first_name: string | null; last_name: string | null; phone_e164: string | null; phone_raw: string | null;
  email: string | null; age: number | null; availability: Slot[]; availability_raw: string | null;
}
interface ApiMe {
  self: {
    id: string; first_name: string | null; last_name: string | null;
    phone_e164: string | null; age: number | null; availability: Slot[];
  };
  role: UserRole; email: string; access_request: { role: string; status: string } | null;
}
interface ApiMessage { id: string; mine: boolean; other_id: string; body: string; created_at: string }
interface ApiNotification {
  id: string; kind: string; title: string; body: string | null; shift_id: string | null; send_at: string; read_at: string | null;
}
interface ApiSwapSide { event: string; task: string | null; starts_at: string; ends_at: string }
interface ApiSwap {
  id: string; mine: boolean; from_shift: ApiSwapSide; to_shift: ApiSwapSide;
  requester: string; partner: string; status: string;
}
interface ApiRequest {
  id: string; role: 'coordinator' | 'organizer'; full_name: string; email: string; organization: string | null;
  status: 'pending' | 'approved' | 'declined'; created_at: string;
}

interface Data {
  me: ApiMe;
  events: ApiEvent[];
  assignments: ApiAssignment[];
  notifications: ApiNotification[];
  messages: ApiMessage[];
  swaps: ApiSwap[];
  roster: ApiRoster[];
  volunteers: ApiVolunteer[];
  coordinators: { id: string; first_name: string | null; last_name: string | null }[];
  requests: ApiRequest[];
}

async function fetchAll(): Promise<Data> {
  // First on its own: it creates or links the volunteer record the rest relies on.
  const me = await api<ApiMe>('/me');
  const staff = RANK[me.role] >= RANK.coordinator;
  const organizer = RANK[me.role] >= RANK.organizer;
  const [s, a, n, m, w, r, v, c, q] = await Promise.all([
    api<Pick<Data, 'events'>>('/schedule'),
    api<Pick<Data, 'assignments'>>('/me/assignments'),
    api<Pick<Data, 'notifications'>>('/me/notifications'),
    api<Pick<Data, 'messages'>>('/me/messages'),
    api<Pick<Data, 'swaps'>>('/me/swaps'),
    staff ? api<Pick<Data, 'roster'>>('/staff/roster') : { roster: [] },
    organizer ? api<Pick<Data, 'volunteers'>>('/organizer/volunteers') : { volunteers: [] },
    organizer ? api<Pick<Data, 'coordinators'>>('/organizer/coordinators') : { coordinators: [] },
    organizer ? api<Pick<Data, 'requests'>>('/staff/access_requests') : { requests: [] },
  ]);
  return { me, ...s, ...a, ...n, ...m, ...w, ...r, ...v, ...c, ...q };
}

/* ---- API rows → what the screens show -------------------------------- */

export function toShift(s: ApiShift, ev: { id: string; name: string }): ShiftItem {
  const registered = s.volunteers.length;
  return {
    id: s.id,
    eventId: ev.id,
    eventTitle: ev.name,
    role: s.task || s.room || 'Shift',
    date: fmtDate(s.starts_at),
    startDate: isoDay(s.starts_at),
    endDate: isoDay(s.ends_at),
    startTime: fmtTime(s.starts_at),
    endTime: fmtTime(s.ends_at),
    startsAt: s.starts_at,
    endsAt: s.ends_at,
    ended: !!s.ends_at && new Date(s.ends_at) < new Date(),
    registered,
    min: s.min,
    max: s.max ?? Math.max(s.min, registered + 1),
    capped: s.max !== null,
    full: s.max !== null && registered >= s.max,
    coordinator: s.coordinator || '',
    coordinatorId: s.coordinator_id,
    task: s.description || '',
    allowSplit: s.allow_split,
    volunteersList: s.volunteers,
  };
}

function toEvent(e: ApiEvent): EventItem {
  const shifts = e.shifts.map((s) => toShift(s, e));
  const sum = (f: (s: ShiftItem) => number) => shifts.reduce((n, s) => n + f(s), 0);
  const point = [e.landmark, e.street].filter(Boolean).join(' · ') || e.address || tr('To be announced');
  const oneDay = isoDay(e.starts_at) === isoDay(e.ends_at);
  return {
    id: e.id,
    slug: e.slug,
    title: e.name,
    published: !!e.published_at,
    ended: new Date(e.ends_at) < new Date(),
    startsAt: e.starts_at,
    startDate: isoDay(e.starts_at),
    endDate: isoDay(e.ends_at),
    dateShort: oneDay ? fmtDate(e.starts_at) : `${fmtDate(e.starts_at)} – ${fmtDate(e.ends_at)}`,
    city: e.city,
    street: e.street || '',
    landmark: e.landmark || '',
    meetingPoint: `${point}, ${e.city}`,
    description: e.description || '',
    image: imageUrl(e.image || DEFAULT_PHOTO),
    photo: e.image || DEFAULT_PHOTO,
    registered: sum((s) => s.registered),
    min: sum((s) => s.min),
    max: sum((s) => s.max),
    missing: sum((s) => Math.max(0, s.min - s.registered)),
    minAge: e.min_age,
    ageRestriction: e.min_age ? `${e.min_age}+` : undefined,
    shiftsCovered: shifts.filter((s) => s.registered >= s.min).length,
    totalShifts: shifts.length,
    shifts,
    mapPin: { x: e.map_x, y: e.map_y, icon: 'volunteer_activism', color: '#00543B' },
  };
}

function toStatus(a: ApiAssignment): TeamStatus {
  if (a.checked_out_at) return 'Checked out';
  if (a.status === 'present') return 'Present';
  if (a.status === 'late') return 'Late';
  if (a.status === 'absent') return 'Absent';
  return 'Expected';
}

const onSite = (m: TeamMember) => m.status === 'Present' || m.status === 'Late';
export const countOnSite = (team: TeamMember[]) => team.filter(onSite).length;

function buildView(d: Data, activeEventId: string | null) {
  const events = d.events.map(toEvent).sort((a, b) => Number(a.ended) - Number(b.ended));
  const shifts = events.flatMap((e) => e.shifts);
  const shiftById = new Map(shifts.map((s) => [s.id, s]));

  const me: Me = {
    id: d.me.self.id,
    name: fullName(d.me.self.first_name, d.me.self.last_name),
    shortName: shortName(d.me.self.first_name, d.me.self.last_name),
    firstName: d.me.self.first_name || '',
    lastName: d.me.self.last_name || '',
    phone: d.me.self.phone_e164 || '',
    age: d.me.self.age,
    slots: d.me.self.availability,
    role: d.me.role,
    email: d.me.email,
    accessRequest: d.me.access_request,
  };

  const byStart = (a: ShiftItem, b: ShiftItem) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9');
  const myShifts: MyAssignment[] = d.assignments
    .flatMap((a) => {
      const shift = shiftById.get(a.shift_id);
      return shift
        ? [{ shift, confirmed: !!a.confirmed_at, checkIn: a.checked_in_at, checkOut: a.checked_out_at, minutes: a.minutes_worked }]
        : [];
    })
    .sort((a, b) => byStart(a.shift, b.shift));

  const roster: TeamMember[] = d.roster.map((r) => ({
    shiftId: r.shift_id,
    id: r.volunteer_id,
    name: fullName(r.first_name, r.last_name),
    shortName: shortName(r.first_name, r.last_name),
    status: toStatus(r),
    confirmed: !!r.confirmed_at,
    checkIn: r.checked_in_at,
    checkOut: r.checked_out_at,
    minutes: r.minutes_worked,
  }));

  const volunteers: VolunteerRecord[] = d.volunteers.map((v) => {
    const mine = roster.filter((r) => r.id === v.id);
    return {
      id: v.id,
      name: fullName(v.first_name, v.last_name),
      shortName: shortName(v.first_name, v.last_name),
      email: v.email || tr('Not given'),
      phone: v.phone_e164 || v.phone_raw || tr('Not given'),
      age: v.age ? String(v.age) : tr('Not given'),
      slots: v.availability,
      availability: fmtAvailability(v.availability, v.availability_raw),
      availabilityRaw: v.availability_raw,
      needsReview: !v.availability.length && !!v.availability_raw,
      minutes: mine.reduce((n, r) => n + r.minutes, 0),
      shifts: mine.flatMap((r) => shiftById.get(r.shiftId) ?? []),
    };
  });

  const coordinators: CoordinatorRecord[] = d.coordinators.map((c) => ({
    id: c.id,
    name: fullName(c.first_name, c.last_name),
    shifts: shifts.filter((s) => s.coordinatorId === c.id),
  }));

  // Coordinator: the shift running now, else the next one, else the last one.
  const myLed = shifts.filter((s) => s.coordinatorId === me.id).sort(byStart);
  const currentShift = myLed.find((s) => !s.ended) ?? myLed[myLed.length - 1] ?? null;
  const nextShift = currentShift ? myLed[myLed.indexOf(currentShift) + 1] ?? null : null;

  const messages: Record<string, ChatMessage[]> = {};
  for (const m of d.messages) {
    (messages[m.other_id] ??= []).push({
      id: m.id, sender: m.mine ? 'me' : 'them', text: m.body, time: fmtTime(m.created_at),
    });
  }

  const notifications: NotificationItem[] = d.notifications.map((n) => ({
    id: n.id, kind: n.kind, title: n.title, body: n.body || '', shiftId: n.shift_id,
    time: `${fmtDate(n.send_at)}, ${fmtTime(n.send_at)}`, unread: !n.read_at,
  }));

  const side = (s: ApiSwapSide) => `${s.task || tr('Shift')}, ${s.event} · ${fmtDate(s.starts_at)} ${fmtRange(s.starts_at, s.ends_at)}`;
  const swaps: SwapRecord[] = d.swaps.map((s) => ({
    id: s.id, mine: s.mine, from: side(s.from_shift), to: side(s.to_shift), requester: s.requester, partner: s.partner,
    status: (s.status[0].toUpperCase() + s.status.slice(1)) as SwapRecord['status'],
  }));

  const accessRequests: AccessRequest[] = d.requests.map((r) => ({
    id: r.id, name: r.full_name, role: r.role, email: r.email,
    organization: r.organization || tr('No organization given'),
    submitted: `${fmtDate(r.created_at)}, ${fmtTime(r.created_at)}`,
    status: r.status === 'pending' ? 'Pending' : r.status === 'approved' ? 'Approved' : 'Declined',
  }));

  return {
    me, events, shifts, myShifts, roster, volunteers, coordinators, myLed, currentShift, nextShift,
    messages, notifications, accessRequests, swaps,
    /** The event the organizer pages work on. */
    activeEvent: events.find((e) => e.id === activeEventId) ?? events[0] ?? null,
    upcoming: myShifts.filter((m) => !m.shift.ended && !m.checkOut),
    completed: myShifts.filter((m) => m.shift.ended || m.checkOut).reverse(),
  };
}

type View = ReturnType<typeof buildView>;

/* ---- Context ---------------------------------------------------------- */

export type Status = 'loading' | 'signed-out' | 'mfa' | 'error' | 'ready';

export interface EventDraft {
  /** The event being edited; empty for a new one. */
  id: string;
  title: string; desc: string; starts: string; ends: string; adultsOnly: boolean; photo: string;
  street: string; landmark: string; x: number; y: number;
}
const newDraft = (): EventDraft => ({
  id: '',
  title: '', desc: '', starts: isoDay(), ends: isoDay(), adultsOnly: false,
  photo: DEFAULT_PHOTO, street: '', landmark: '', x: 46, y: 52,
});

type Prefs = Record<'volunteer' | 'organizer' | 'coordinator', Record<string, boolean>>;
const PREFS_KEY = 'relay-prefs';
const DEFAULT_PREFS: Prefs = {
  volunteer: { 'Shift reminders': true, 'Open spots nearby': true, 'Messages & chat': true, 'Friend invites': false },
  organizer: { 'Access requests': true, 'Understaffed shifts': true, 'Replacement updates': true, 'Schedule changes': false },
  coordinator: { 'Shift reminders': true, 'New assignments': true, 'Replacement updates': true, 'Handover reminders': true },
};

interface AppContextValue extends View {
  status: Status;
  errorMessage: string;
  /** Where organizer sub-pages go back to. */
  eventHome: string;
  team: (shiftId: string) => TeamMember[];
  setActiveEvent: (id: string) => void;
  refresh: () => Promise<void>;
  /** Runs a change, reloads, and shows the outcome. False means it failed. */
  act: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  draft: EventDraft;
  setDraft: (patch: Partial<EventDraft> | null) => void;
  importFiles: File[];
  setImportFiles: (files: File[]) => void;
  prefs: Prefs;
  setPref: (role: keyof Prefs, key: string, val: boolean) => void;
  push: boolean;
  setPush: (on: boolean) => void;
}

const EMPTY = { me: null, events: [], shifts: [], myShifts: [], roster: [], volunteers: [], coordinators: [],
  myLed: [], currentShift: null, nextShift: null, messages: {}, notifications: [], accessRequests: [], swaps: [],
  activeEvent: null, upcoming: [], completed: [] } as unknown as View; // pages render only once status is "ready"

const AppContext = createContext<AppContextValue | null>(null);

const needsMfa = async (session: Session) => {
  if (session.user.app_metadata.role !== 'admin') return false;
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel !== 'aal2';
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<Status>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [activeEventId, setActiveEventId] = useState(() => localStorage.getItem('relay-event'));
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [draft, setDraftState] = useState(newDraft);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
      return {
        volunteer: { ...DEFAULT_PREFS.volunteer, ...saved.volunteer },
        organizer: { ...DEFAULT_PREFS.organizer, ...saved.organizer },
        coordinator: { ...DEFAULT_PREFS.coordinator, ...saved.coordinator },
      };
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const [push, setPushState] = useState(() => localStorage.getItem('relay-push') === '1');
  const seen = useRef<Set<string> | null>(null);
  const loadId = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 2800);
  }, []);

  const load = useCallback(async (background = false) => {
    const id = ++loadId.current;
    const latest = () => id === loadId.current;
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) {
      if (latest()) { setData(null); setStatus('signed-out'); }
      return;
    }
    try {
      if (await needsMfa(auth.session)) {
        if (latest()) setStatus('mfa');
        return;
      }
      const next = await fetchAll();
      if (latest()) { setData(next); setStatus('ready'); }
    } catch (e) {
      if (!latest()) return;
      // A failed poll keeps the last good data on screen.
      if (background && !(e instanceof ApiError && e.status === 401)) return;
      setErrorMessage(e instanceof Error ? e.message : 'Something went wrong');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? ''));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId === null) return;
    setStatus('loading');
    setData(null);
    void load();
  }, [userId, load]);

  useEffect(() => {
    if (status !== 'ready') return;
    const tick = () => { if (document.visibilityState === 'visible') void load(true); };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [status, load]);

  useEffect(() => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)), [prefs]);

  const setPush = useCallback((on: boolean) => {
    localStorage.setItem('relay-push', on ? '1' : '0');
    setPushState(on);
  }, []);

  // Pop up what arrived since the last load; the first load only sets the baseline.
  useEffect(() => {
    if (!data) { seen.current = null; return; }
    const before = seen.current;
    seen.current = new Set(data.notifications.map((n) => n.id));
    if (before && push) {
      data.notifications.filter((n) => !n.read_at && !before.has(n.id)).slice(0, 3)
        .forEach((n) => dispatchBrowserNotification(n.title, n.body ?? ''));
    }
  }, [data, push]);

  // Once data is on screen, a failed reload must not replace it with an error page.
  const refresh = useCallback(() => load(status === 'ready'), [load, status]);

  const act = useCallback(async (change: () => Promise<unknown>, done?: string) => {
    try {
      await change();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong';
      showToast(msg[0].toUpperCase() + msg.slice(1));
      return false;
    }
    await load(true);
    if (done) showToast(done);
    return true;
  }, [load, showToast]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const setActiveEvent = useCallback((id: string) => {
    localStorage.setItem('relay-event', id);
    setActiveEventId(id);
  }, []);

  const setDraft = useCallback((patch: Partial<EventDraft> | null) => {
    setDraftState((d) => (patch ? { ...d, ...patch } : newDraft()));
  }, []);

  const setPref = useCallback((role: keyof Prefs, key: string, val: boolean) => {
    setPrefs((p) => ({ ...p, [role]: { ...p[role], [key]: val } }));
  }, []);

  const { lang } = useI18n();
  // lang: dates and placeholders in the view are translated text
  const view = useMemo(() => (data ? buildView(data, activeEventId) : EMPTY), [data, activeEventId, lang]);
  const team = useCallback((shiftId: string) => view.roster.filter((r) => r.shiftId === shiftId), [view]);

  return (
    <AppContext.Provider
      value={{
        ...view, status, errorMessage, team, setActiveEvent, refresh, act, signOut, toastMessage, showToast,
        eventHome: view.activeEvent ? `/organizer/event/${view.activeEvent.id}` : '/organizer',
        draft, setDraft, importFiles, setImportFiles, prefs, setPref, push, setPush,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
