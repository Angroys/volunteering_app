import { hasChosenLanguage, useI18n } from '../i18n/I18nContext';
import { tr, trLanguage } from '../i18n/tr';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, ApiError, imageUrl } from '../lib/api';
import { dropFriendToken, keptFriendToken } from '../lib/friendLink';
import { disablePush, syncPush } from '../lib/push';
import { supabase } from '../lib/supabase';
import {
  fmtAvailability, fmtDate, fmtRange, fmtTime, fullName, isoDay, shortName, type Slot,
} from '../lib/format';
import type {
  AccessRequest, ChatMessage, CoordinatorRecord, EventItem, Friend, ImportMatch, JoinRequest, Me, MyAssignment,
  NotificationItem, ShiftItem, SplitRecord, SwapRecord, TeamMember, TeamStatus, UserRole, VolunteerRecord,
} from '../data/types';

const POLL_MS = 30_000;
const NEWS_MS = 4_000;
const LANG_SENT = 'relay-language-sent';
const COORDINATOR_EVENT = 'relay-coordinator-event';
const DEFAULT_PHOTO = '/images/valea-morilor.png';
export const RANK: Record<UserRole, number> = { volunteer: 0, coordinator: 1, organizer: 2, admin: 3 };

/* ---- What the API returns -------------------------------------------- */

interface ApiShift {
  id: string; room: string | null; task: string | null; description: string | null;
  starts_at: string | null; ends_at: string | null; min: number; max: number | null;
  allow_split: boolean; coordinator_id: string | null; coordinator: string | null; volunteers: string[];
  /** Places used; two people sharing one count once. */
  taken?: number;
}
interface ApiEvent {
  id: string; slug: string; name: string; description: string | null; starts_at: string; ends_at: string;
  city: string; street: string | null; landmark: string | null; address: string | null; image: string | null; photos?: string[];
  min_age: number | null; map_x: number; map_y: number; lat: number | null; lng: number | null; published_at: string | null; shifts: ApiShift[];
  /** The caller may manage it. */
  mine?: boolean;
}
interface ApiAssignment {
  shift_id: string; status: 'planned' | 'present' | 'late' | 'absent' | 'may_have_left';
  confirmed_at: string | null; checked_in_at: string | null; checked_out_at: string | null; minutes_worked: number;
  covers_from: string | null; covers_to: string | null;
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
  settings: { lang: 'en' | 'ru' | 'ro'; notify_off: string[]; share_events: boolean };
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

interface ApiSplit {
  id: string | null; mine: boolean; shared: boolean; other: string; handover_at: string;
  shift_id: string; event: string; task: string | null; starts_at: string; ends_at: string;
}
interface ApiJoin { id: string; shift_id: string; name: string; email: string | null; age: number | null; created_at: string }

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
  friends: Friend[];
  events_together: number;
  splits: ApiSplit[];
  joins: { shift_id: string; status: 'pending' | 'declined' }[];
  waiting: ApiJoin[];
  matches: ImportMatch[];
}

async function fetchAll(): Promise<Data> {
  // First on its own: it creates or links the volunteer record the rest relies on.
  const me = await api<ApiMe>('/me');
  const staff = RANK[me.role] >= RANK.coordinator;
  const organizer = RANK[me.role] >= RANK.organizer;
  const [s, a, n, m, w, f, p, j, r, v, c, q, o, i] = await Promise.all([
    api<Pick<Data, 'events'>>('/schedule'),
    api<Pick<Data, 'assignments'>>('/me/assignments'),
    api<Pick<Data, 'notifications'>>(`/me/notifications?lang=${trLanguage()}`),
    api<Pick<Data, 'messages'>>('/me/messages'),
    api<Pick<Data, 'swaps'>>('/me/swaps'),
    api<Pick<Data, 'friends' | 'events_together'>>('/me/friends'),
    api<Pick<Data, 'splits'>>('/me/splits'),
    api<Pick<Data, 'joins'>>('/me/requests'),
    staff ? api<Pick<Data, 'roster'>>('/staff/roster') : { roster: [] },
    organizer ? api<Pick<Data, 'volunteers'>>('/organizer/volunteers') : { volunteers: [] },
    organizer ? api<Pick<Data, 'coordinators'>>('/organizer/coordinators') : { coordinators: [] },
    organizer ? api<Pick<Data, 'requests'>>('/staff/access_requests') : { requests: [] },
    organizer ? api<Pick<Data, 'waiting'>>('/organizer/joins') : { waiting: [] },
    organizer ? api<Pick<Data, 'matches'>>('/organizer/matches') : { matches: [] },
  ]);
  return { me, ...s, ...a, ...n, ...m, ...w, ...f, ...p, ...j, ...r, ...v, ...c, ...q, ...o, ...i };
}

/* ---- API rows → what the screens show -------------------------------- */

export function toShift(s: ApiShift, ev: { id: string; name: string }): ShiftItem {
  const registered = s.taken ?? s.volunteers.length;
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
    mine: e.mine ?? true,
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
    photos: e.photos ?? [],
    registered: sum((s) => s.registered),
    min: sum((s) => s.min),
    max: sum((s) => s.max),
    missing: sum((s) => (s.ended ? 0 : Math.max(0, s.min - s.registered))),
    minAge: e.min_age,
    ageRestriction: e.min_age ? `${e.min_age}+` : undefined,
    shiftsCovered: shifts.filter((s) => s.registered >= s.min).length,
    totalShifts: shifts.length,
    shifts,
    mapPin: { x: e.map_x, y: e.map_y, icon: 'volunteer_activism', color: '#00543B' },
    lat: e.lat,
    lng: e.lng,
  };
}

function toStatus(a: ApiAssignment): TeamStatus {
  if (a.checked_out_at) return 'Checked out';
  if (a.status === 'present') return 'Present';
  if (a.status === 'late') return 'Late';
  if (a.status === 'absent') return 'Absent';
  return 'Expected';
}

/** "14:00 – 16:00" when the spot is shared, else null. */
const partOf = (a: ApiAssignment, s?: ShiftItem) =>
  a.covers_from || a.covers_to
    ? `${a.covers_from ? fmtTime(a.covers_from) : s?.startTime ?? ''} – ${a.covers_to ? fmtTime(a.covers_to) : s?.endTime ?? ''}`
    : null;

const onSite = (m: TeamMember) => m.status === 'Present' || m.status === 'Late';
export const countOnSite = (team: TeamMember[]) => team.filter(onSite).length;

function buildView(d: Data, activeEventId: string | null, coordinatorEventId: string | null) {
  const events = d.events.map(toEvent).sort((a, b) => Number(a.ended) - Number(b.ended));
  const managed = events.filter((e) => e.mine);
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
        ? [{ shift, confirmed: !!a.confirmed_at, checkIn: a.checked_in_at, checkOut: a.checked_out_at, minutes: a.minutes_worked, part: partOf(a, shift) }]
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
    part: partOf(r, shiftById.get(r.shift_id)),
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
  // Organizers and admins can look at a whole event this way. The server still decides what they may do.
  const coordinatorEvent = me.role === 'admin' || me.role === 'organizer' ? managed.find((e) => e.id === coordinatorEventId) ?? null : null;
  const ownLed = shifts.filter((s) => s.coordinatorId === me.id).sort(byStart);
  const myLed = coordinatorEvent ? [...coordinatorEvent.shifts].sort(byStart) : ownLed;
  const currentShift = myLed.find((s) => !s.ended) ?? myLed[myLed.length - 1] ?? null;
  // A whole event has shifts side by side; the next team is the first one that starts later.
  const later = currentShift ? myLed.slice(myLed.indexOf(currentShift) + 1) : [];
  const nextShift = (coordinatorEvent ? later.find((s) => (s.startsAt ?? '9') > (currentShift?.startsAt ?? '9')) : later[0]) ?? null;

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

  const splits: SplitRecord[] = d.splits.map((p) => ({
    id: p.id, mine: p.mine, shared: p.shared, other: p.other, handover: fmtTime(p.handover_at), shiftId: p.shift_id,
    title: [p.task, p.event].filter(Boolean).join(', '), when: `${fmtDate(p.starts_at)} ${fmtRange(p.starts_at, p.ends_at)}`,
  }));

  const joinRequests: JoinRequest[] = d.waiting.flatMap((w) => {
    const shift = shiftById.get(w.shift_id);
    return shift
      ? [{ id: w.id, shift, name: w.name, email: w.email || tr('Not given'), age: w.age, asked: `${fmtDate(w.created_at)}, ${fmtTime(w.created_at)}` }]
      : [];
  });

  return {
    splits, joinRequests, matches: d.matches,
    friends: d.friends.filter((f) => f.status === 'accepted'),
    friendRequests: d.friends.filter((f) => f.status === 'pending'),
    eventsTogether: d.events_together,
    sharesEvents: d.me.settings.share_events,
    /** What became of my requests to join, by shift. */
    myRequests: new Map(d.joins.map((j) => [j.shift_id, j.status])),
    /** Events I created or was added to; all of them for admins. The organizer pages show only these. */
    managed,
    me, events, shifts, myShifts, roster, volunteers, coordinators, myLed, currentShift, nextShift,
    messages, notifications, accessRequests, swaps,
    /** Shifts I am the coordinator of, whatever event an admin is looking at. */
    ownLed,
    /** The event an admin chose to see as its coordinator. */
    coordinatorEvent,
    /** The event the organizer pages work on. */
    activeEvent: managed.find((e) => e.id === activeEventId) ?? managed[0] ?? null,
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
  title: string; desc: string; starts: string; ends: string; adultsOnly: boolean; photo: string; photos: string[];
  street: string; landmark: string; x: number; y: number; lat: number | null; lng: number | null;
}
const newDraft = (): EventDraft => ({
  id: '',
  title: '', desc: '', starts: isoDay(), ends: isoDay(), adultsOnly: false,
  photo: DEFAULT_PHOTO, photos: [], street: '', landmark: '', x: 46, y: 52, lat: null, lng: null,
});

/** The switches on each role's settings page, and the topic the server knows them by. */
const TOPICS = {
  volunteer: { 'Shift reminders': 'reminders', 'Open spots nearby': 'spots', 'Messages & chat': 'messages', 'Friend invites': 'friends' },
  organizer: { 'Requests to join': 'joins', 'Access requests': 'access', 'Understaffed shifts': 'understaffed' },
  coordinator: { 'Shift reminders': 'reminders', 'New assignments': 'assignments', 'Replacement updates': 'replacement', 'Handover reminders': 'handover' },
} as const;
export type PrefRole = keyof typeof TOPICS;
export interface Pref { topic: string; label: string; on: boolean }

interface AppContextValue extends View {
  status: Status;
  errorMessage: string;
  /** Where organizer sub-pages go back to. */
  eventHome: string;
  team: (shiftId: string) => TeamMember[];
  setActiveEvent: (id: string) => void;
  /** Admins only: whose coordinator pages to show. */
  setCoordinatorEvent: (id: string | null) => void;
  refresh: () => Promise<void>;
  /** Runs a change, reloads, and shows the outcome. False means it failed. */
  act: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  /** True after pressing Sign out, so the next person doesn't land on the last page. */
  leftOnPurpose: boolean;
  toastMessage: string | null;
  toastFailed: boolean;
  showToast: (msg: string, failed?: boolean) => void;
  draft: EventDraft;
  setDraft: (patch: Partial<EventDraft> | null) => void;
  importFiles: File[];
  setImportFiles: (files: File[]) => void;
  prefs: (role: PrefRole) => Pref[];
  setPref: (topic: string, on: boolean) => void;
}

const EMPTY = { me: null, events: [], managed: [], shifts: [], myShifts: [], roster: [], volunteers: [], coordinators: [],
  myLed: [], ownLed: [], coordinatorEvent: null, currentShift: null, nextShift: null, messages: {}, notifications: [], accessRequests: [], swaps: [],
  splits: [], joinRequests: [], matches: [], friends: [], friendRequests: [], myRequests: new Map(),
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
  const [coordinatorEventId, setCoordinatorEventId] = useState(() => sessionStorage.getItem(COORDINATOR_EVENT));
  const [leftOnPurpose, setLeftOnPurpose] = useState(false);
  /** Switched-off topics on screen while they are being saved. */
  const [pendingOff, setPendingOff] = useState<string[] | null>(null);
  const latestOff = useRef<string[] | null>(null);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastFailed, setToastFailed] = useState(false);
  const [draft, setDraftState] = useState(newDraft);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const loadId = useRef(0);

  const showToast = useCallback((msg: string, failed = false) => {
    setToastMessage(msg);
    setToastFailed(failed);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 2800);
  }, []);

  const setCoordinatorEvent = useCallback((id: string | null) => {
    if (id) sessionStorage.setItem(COORDINATOR_EVENT, id);
    else sessionStorage.removeItem(COORDINATOR_EVENT);
    setCoordinatorEventId(id);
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
    latestOff.current = null;
    setPendingOff(null);
    if (userId) setLeftOnPurpose(false);
    else setCoordinatorEvent(null);
    void load();
  }, [userId, load, setCoordinatorEvent]);

  useEffect(() => {
    if (status !== 'ready') return;
    const tick = () => { if (document.visibilityState === 'visible') void load(true); };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [status, load]);

  // Every request, answer and change comes with a notice. Looking only for new
  // notices is cheap, so it runs often; the rest reloads when there is one.
  // Asking again after a cancel sends no second notice, so organizers also get the waiting list.
  const shown = useRef<Data | null>(null);
  shown.current = data;
  useEffect(() => {
    if (status !== 'ready') return;
    let busy = false;
    let stopped = false;
    const look = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const { notifications } = await api<Pick<Data, 'notifications'>>(`/me/notifications?lang=${trLanguage()}`);
        const known = new Set(shown.current?.notifications.map((n) => n.id));
        const news = notifications.filter((n) => !known.has(n.id));
        const me = shown.current?.me;
        const { waiting } = me && RANK[me.role] >= RANK.organizer ? await api<Pick<Data, 'waiting'>>('/organizer/joins') : { waiting: null };
        const ids = (list?: { id: string }[]) => (list ?? []).map((w) => w.id).sort().join();
        if (!stopped && (news.length || (waiting && ids(waiting) !== ids(shown.current?.waiting)))) {
          await load(true);
          const fresh = news.find((n) => !n.read_at);
          if (!stopped && fresh) showToast(fresh.title);
        }
      } catch { /* the next look tries again */ } finally { busy = false; }
    };
    const timer = setInterval(look, NEWS_MS);
    return () => { stopped = true; clearInterval(timer); };
  }, [status, load, showToast]);

  // Once data is on screen, a failed reload must not replace it with an error page.
  const refresh = useCallback(() => load(status === 'ready'), [load, status]);

  const act = useCallback(async (change: () => Promise<unknown>, done?: string) => {
    try {
      await change();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong';
      showToast(msg[0].toUpperCase() + msg.slice(1), true);
      return false;
    }
    await load(true);
    if (done) showToast(done);
    return true;
  }, [load, showToast]);

  const signOut = useCallback(async () => {
    setLeftOnPurpose(true);
    dropFriendToken();
    await disablePush().catch(() => {}); // the next person on this device must not get my notifications
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const setActiveEvent = useCallback((id: string) => {
    localStorage.setItem('relay-event', id);
    setActiveEventId(id);
  }, []);

  const setDraft = useCallback((patch: Partial<EventDraft> | null) => {
    setDraftState((d) => (patch ? { ...d, ...patch } : newDraft()));
  }, []);

  // Settings are saved one after another, so the last choice is the one that stays.
  const saveSettings = useCallback((body: { notify_off?: string[]; lang?: string }) => {
    const save = saving.current.catch(() => {}).then(() => api('/me/settings', { method: 'PUT', body }));
    saving.current = save;
    return save;
  }, []);

  const savedOff = data?.me.settings.notify_off;
  const notifyOff = pendingOff ?? savedOff;
  const prefs = useCallback((role: PrefRole) =>
    Object.entries(TOPICS[role]).map(([label, topic]) => ({ label, topic, on: !notifyOff?.includes(topic) })), [notifyOff]);

  const setPref = useCallback((topic: string, on: boolean) => {
    const off = (latestOff.current ?? savedOff ?? []).filter((x) => x !== topic).concat(on ? [] : [topic]);
    latestOff.current = off;
    setPendingOff(off);
    const settle = () => {
      if (latestOff.current !== off) return false; // a later choice is on its way, with this one in it
      latestOff.current = null;
      setPendingOff(null);
      void load(true);
      return true;
    };
    saveSettings({ notify_off: off }).then(
      () => {
        setData((d) => d && { ...d, me: { ...d.me, settings: { ...d.me.settings, notify_off: off } } });
        settle();
      },
      () => { if (settle()) showToast('Couldn’t save that setting. Try again.', true); }
    );
  }, [savedOff, load, saveSettings, showToast]);

  const { lang, setLang } = useI18n();
  const myId = data?.me.self.id;

  // The server writes notifications in this language, also the ones pushed to a phone.
  // A choice is sent once. Sending it on every poll would undo a choice made on another device.
  const sendingLang = useRef('');
  useEffect(() => {
    if (status !== 'ready' || !data) return;
    if (!hasChosenLanguage()) {
      if (data.me.settings.lang !== lang) setLang(data.me.settings.lang);
      return;
    }
    const choice = `${data.me.self.id}:${lang}`;
    if (sendingLang.current === choice || localStorage.getItem(LANG_SENT) === choice) return;
    sendingLang.current = choice;
    saveSettings({ lang })
      .then(() => localStorage.setItem(LANG_SENT, choice))
      .catch(() => {}) // the next poll tries again
      .finally(() => { if (sendingLang.current === choice) sendingLang.current = ''; });
  }, [status, data, lang, setLang, saveSettings]);

  // Notifications come from the server already translated.
  const loadedLang = useRef(lang);
  useEffect(() => {
    if (loadedLang.current === lang) return;
    loadedLang.current = lang;
    if (status === 'ready') void load(true);
  }, [status, lang, load]);

  useEffect(() => { if (myId) syncPush().catch(() => {}); }, [myId]);

  // A friend's link opened before signing in or signing up. Runs with every load, so a lost connection only delays it.
  const acceptingLink = useRef('');
  useEffect(() => {
    if (status !== 'ready' || !data) return;
    void (async () => {
      const { data: auth } = await supabase.auth.getSession();
      const saved = auth.session?.user.user_metadata.friend_link as string | undefined;
      const token = keptFriendToken() ?? saved;
      if (!token || acceptingLink.current === token) return;
      acceptingLink.current = token;
      try {
        const { name } = await api<{ name: string }>(`/me/friend-link/${encodeURIComponent(token)}/accept`, { method: 'POST' });
        showToast(tr('You and {0} are friends now', name || tr('Someone')));
      } catch (e) {
        if (!(e instanceof ApiError) || ![400, 404].includes(e.status)) {
          acceptingLink.current = '';
          return;
        }
        showToast(e.message[0].toUpperCase() + e.message.slice(1), true);
      }
      dropFriendToken();
      // Otherwise the next sign-in would bring back a friend removed since.
      if (saved) await supabase.auth.updateUser({ data: { friend_link: null } });
      void load(true);
    })();
  }, [status, data, load, showToast]);

  // lang: dates and placeholders in the view are translated text
  const view = useMemo(() => (data ? buildView(data, activeEventId, coordinatorEventId) : EMPTY), [data, activeEventId, coordinatorEventId, lang]);
  useEffect(() => {
    if (data && coordinatorEventId && !view.coordinatorEvent) setCoordinatorEvent(null); // deleted, or not an organizer
  }, [data, view, coordinatorEventId, setCoordinatorEvent]);
  const team = useCallback((shiftId: string) => view.roster.filter((r) => r.shiftId === shiftId), [view]);

  return (
    <AppContext.Provider
      value={{
        ...view, status, errorMessage, team, setActiveEvent, setCoordinatorEvent, refresh, act, signOut, leftOnPurpose, toastMessage, toastFailed, showToast,
        eventHome: view.activeEvent ? `/organizer/event/${view.activeEvent.id}` : '/organizer',
        draft, setDraft, importFiles, setImportFiles, prefs, setPref,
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
