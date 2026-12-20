import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AccessRequest,
  AppNotification,
  AttendanceStatus,
  AvailabilitySlot,
  ChatMessage,
  CoordinatorRecord,
  EventItem,
  FriendItem,
  INITIAL_ADMIN_REQUESTS,
  INITIAL_COORDINATORS,
  INITIAL_EVENTS,
  INITIAL_FRIENDS,
  INITIAL_MESSAGES,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORG_ACCESS_REQUESTS,
  INITIAL_PROFILES,
  INITIAL_SHIFTS,
  INITIAL_SWAP_REQUESTS,
  INITIAL_VOLUNTEERS,
  INCOMING_TEAM_INITIAL,
  NotificationChannels,
  OrganizerAdminRequest,
  ShiftItem,
  ShiftSwapRequest,
  UserProfile,
  UserRole,
  VolunteerRecord,
} from '../data/mockData';
import {
  dispatchBrowserNotification,
  downloadJsonFile,
  formatAvailabilitySlots,
  formatCurrentTime,
  toShortName,
} from '../utils/notifications';
import { useI18n } from '../i18n/I18nContext';

export interface AutoAssignRules {
  fullAvailability: boolean;
  minimumFirst: boolean;
  respectCapacity: boolean;
  noOverlap: boolean;
  preferredRoles: boolean;
  consecutiveConsent: boolean;
}

export interface AutoAssignPlanItem {
  shiftId: string;
  shiftLabel: string;
  volunteerId: string;
  volunteerName: string;
  reason: string;
}

export interface AutoAssignSkippedItem {
  volunteerId: string;
  volunteerName: string;
  reason: string;
}

export interface AutoAssignPlan {
  eventId: string;
  assignments: AutoAssignPlanItem[];
  skipped: AutoAssignSkippedItem[];
  shortShifts: { shiftId: string; role: string; time: string; registered: number; min: number; max: number }[];
}

export interface DraftEventForm {
  editingId?: string;
  title: string;
  desc: string;
  starts: string;
  ends: string;
  startTime: string;
  endTime: string;
  ageReq: 'All ages' | '18+';
  photo: string;
  published: boolean;
}

interface PersistedState {
  currentRole: UserRole;
  profiles: Record<UserRole, UserProfile>;
  accountPasswords: Record<string, string>;
  events: EventItem[];
  activeEventId: string;
  shifts: ShiftItem[];
  volunteers: VolunteerRecord[];
  coordinators: CoordinatorRecord[];
  orgAccessRequests: AccessRequest[];
  adminRequests: OrganizerAdminRequest[];
  registeredEventIds: string[];
  confirmedEventIds: string[];
  friends: FriendItem[];
  shareEventsWithFriends: boolean;
  messages: Record<string, ChatMessage[]>;
  notifications: AppNotification[];
  notificationChannels: Record<UserRole, NotificationChannels>;
  swapRequests: ShiftSwapRequest[];
  splitHandoverTime: string;
  splitPartner: string;
  schedulePublished: boolean;
  orgNotifPrefs: Record<string, boolean>;
  coordNotifPrefs: Record<string, boolean>;
  volReminderPrefs: Record<string, boolean>;
  autoAssignRules: AutoAssignRules;
  replacementStatus: 'idle' | 'invited' | 'accepted' | 'checked-in';
  handoverIncoming: { name: string; status: 'Present' | 'Expected' }[];
  handoverExtended: boolean;
  handoverComplete: boolean;
  handoverInvited: boolean;
  draftLocation: { street: string; landmark: string; x: number; y: number };
  draftEventForm: DraftEventForm;
  lastScannedVolunteer: { name: string; role: string; arrival: string; departure?: string; hours?: string };
}

const DEFAULT_EVENT_DRAFT: DraftEventForm = {
  title: '',
  desc: '',
  starts: '19 Dec 2026',
  ends: '19 Dec 2026',
  startTime: '08:00',
  endTime: '12:00',
  ageReq: 'All ages',
  photo: '/images/valea-morilor.png',
  published: false,
};

const DEFAULT_STATE: PersistedState = {
  currentRole: 'volunteer',
  profiles: INITIAL_PROFILES,
  accountPasswords: {
    'volunteer@example.com': 'demo1234',
    'organizer@example.com': 'demo1234',
    'coordinator@example.com': 'demo1234',
    'admin@relay.example': 'demo1234',
  },
  events: INITIAL_EVENTS,
  activeEventId: 'valea-morilor',
  shifts: INITIAL_SHIFTS,
  volunteers: INITIAL_VOLUNTEERS,
  coordinators: INITIAL_COORDINATORS,
  orgAccessRequests: INITIAL_ORG_ACCESS_REQUESTS,
  adminRequests: INITIAL_ADMIN_REQUESTS,
  registeredEventIds: ['valea-morilor'],
  confirmedEventIds: [],
  friends: INITIAL_FRIENDS,
  shareEventsWithFriends: true,
  messages: INITIAL_MESSAGES,
  notifications: INITIAL_NOTIFICATIONS,
  notificationChannels: {
    volunteer: { inApp: true, push: false, email: true, emailAddress: 'volunteer@example.com' },
    organizer: { inApp: true, push: false, email: true, emailAddress: 'organizer@example.com' },
    coordinator: { inApp: true, push: false, email: true, emailAddress: 'coordinator@example.com' },
    admin: { inApp: true, push: false, email: true, emailAddress: 'admin@relay.example' },
  },
  swapRequests: INITIAL_SWAP_REQUESTS,
  splitHandoverTime: '10:00',
  splitPartner: 'Lia D.',
  schedulePublished: true,
  orgNotifPrefs: {
    'Access requests': true,
    'Understaffed shifts': true,
    'Replacement updates': true,
    'Schedule changes': false,
  },
  coordNotifPrefs: {
    'Shift reminders': true,
    'New assignments': true,
    'Replacement updates': true,
    'Handover reminders': true,
  },
  volReminderPrefs: {
    'Shift reminders': true,
    'Open spots nearby': true,
    'Messages & chat': true,
    'Friend invites': false,
  },
  autoAssignRules: {
    fullAvailability: true,
    minimumFirst: true,
    respectCapacity: true,
    noOverlap: true,
    preferredRoles: true,
    consecutiveConsent: true,
  },
  replacementStatus: 'idle',
  handoverIncoming: INCOMING_TEAM_INITIAL,
  handoverExtended: false,
  handoverComplete: false,
  handoverInvited: false,
  draftLocation: { street: 'Str. Alexei Mateevici', landmark: 'Main stairs', x: 28, y: 45 },
  draftEventForm: DEFAULT_EVENT_DRAFT,
  lastScannedVolunteer: { name: 'Ana M.', role: 'Logistics', arrival: '08:00', departure: '11:47', hours: '3 h 47 min' },
};

const STORAGE_KEY = 'relay-app-state-v2';

interface AppContextValue extends PersistedState {
  toastMessage: string | null;
  showToast: (msg: string) => void;
  setCurrentRole: (role: UserRole) => void;
  setActiveEventId: (eventId: string) => void;
  setDraftEventForm: (patch: Partial<DraftEventForm>) => void;
  resetDraftEventForm: () => void;
  canJoinEvent: (event: EventItem) => { ok: boolean; reason?: string };
  registerForEvent: (eventId: string) => { ok: boolean; reason?: string };
  leaveEvent: (eventId: string) => void;
  toggleConfirmEvent: (eventId: string) => void;
  acceptFriend: (id: string) => void;
  declineFriend: (id: string) => void;
  addFriendByName: (name: string) => void;
  setShareEventsWithFriends: (val: boolean) => void;
  sendMessage: (threadId: string, text: string, senderRole: 'volunteer' | 'coordinator') => void;
  pushNotification: (
    audience: 'volunteer' | 'coordinator' | 'organizer',
    title: string,
    body: string,
    to: string,
    icon?: string
  ) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (audience: 'volunteer' | 'coordinator' | 'organizer') => void;
  updateNotificationChannels: (role: UserRole, patch: Partial<NotificationChannels>) => void;
  setSplitHandoverTime: (time: string) => void;
  setSplitPartner: (name: string) => void;
  addEvent: (evt: Omit<EventItem, 'id' | 'mapPin'>) => string;
  updateEvent: (evt: EventItem) => void;
  toggleEventPublished: (eventId: string) => void;
  deleteEvent: (eventId: string) => void;
  updateShift: (shift: ShiftItem) => void;
  addShift: (shift: Omit<ShiftItem, 'id'>) => void;
  deleteShift: (shiftId: string) => void;
  toggleCoordinatorAssigned: (id: string) => void;
  updateOrgAccessRequest: (id: string, status: 'Approved' | 'Declined') => void;
  updateAdminRequest: (id: string, status: 'Approved' | 'Rejected') => void;
  assignVolunteerToShift: (shiftId: string, volunteerNameOrId: string) => void;
  updateVolunteerAvailability: (volunteerId: string, slots: AvailabilitySlot[]) => void;
  updateUserProfile: (role: UserRole, patch: Partial<UserProfile>) => void;
  submitRoleSignup: (payload: {
    role: 'volunteer' | 'organizer' | 'coordinator';
    name: string;
    email: string;
    password: string;
    age?: number;
    organization?: string;
    preferredRole?: string;
    availabilitySlots?: AvailabilitySlot[];
  }) => void;
  resetPassword: (email: string, newPassword: string) => void;
  createShiftSwap: (payload: {
    fromEventId: string;
    targetEventId: string;
    targetVolunteerName: string;
    mode: 'direct' | 'open';
  }) => void;
  respondToShiftSwap: (swapId: string, status: 'Accepted' | 'Declined') => void;
  cancelShiftSwap: (swapId: string) => void;
  markAttendance: (volunteerId: string, status: AttendanceStatus) => void;
  checkInVolunteer: (volunteerId?: string) => void;
  checkOutVolunteer: (volunteerId?: string) => void;
  setAutoAssignRules: (patch: Partial<AutoAssignRules>) => void;
  computeAutoAssignPlan: (eventId: string) => AutoAssignPlan;
  applyAutoAssignPlan: (plan: AutoAssignPlan) => void;
  setSchedulePublished: (val: boolean) => void;
  setOrgNotifPref: (key: string, val: boolean) => void;
  setCoordNotifPref: (key: string, val: boolean) => void;
  setVolReminderPref: (key: string, val: boolean) => void;
  setReplacementStatus: (status: PersistedState['replacementStatus']) => void;
  scanIncomingVolunteer: () => void;
  setHandoverExtended: (val: boolean) => void;
  setHandoverComplete: (val: boolean) => void;
  setHandoverInvited: (val: boolean) => void;
  setDraftLocation: (loc: PersistedState['draftLocation']) => void;
  exportMyData: (role: UserRole) => void;
  deleteMyAccount: (role: UserRole) => void;
  resetDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const timeToMinutes = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
};

const dayFromDate = (dateStr: string): string => {
  const lower = dateStr.toLowerCase();
  if (lower.startsWith('sun')) return 'Sun';
  if (lower.startsWith('sat')) return 'Sat';
  return 'Sat';
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, translateDay, translateShiftRole, localizeEvent } = useI18n();
  const [state, setState] = useState<PersistedState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STATE,
          ...parsed,
          profiles: { ...DEFAULT_STATE.profiles, ...(parsed.profiles ?? {}) },
          messages: { ...DEFAULT_STATE.messages, ...(parsed.messages ?? {}) },
          notificationChannels: {
            ...DEFAULT_STATE.notificationChannels,
            ...(parsed.notificationChannels ?? {}),
          },
          autoAssignRules: {
            ...DEFAULT_STATE.autoAssignRules,
            ...(parsed.autoAssignRules ?? {}),
          },
          accountPasswords: {
            ...DEFAULT_STATE.accountPasswords,
            ...(parsed.accountPasswords ?? {}),
          },
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_STATE;
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const pushNotification = useCallback(
    (
      audience: 'volunteer' | 'coordinator' | 'organizer',
      title: string,
      body: string,
      to: string,
      icon = 'notifications'
    ) => {
      const newNotif: AppNotification = {
        id: `nt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        audience,
        title,
        body,
        time: formatCurrentTime(),
        read: false,
        icon,
        to,
      };
      setState((s) => {
        const channel = s.notificationChannels[audience];
        if (channel?.push) {
          dispatchBrowserNotification(title, body);
        }
        return {
          ...s,
          notifications: [newNotif, ...s.notifications].slice(0, 40),
        };
      });
    },
    []
  );

  const setCurrentRole = useCallback((currentRole: UserRole) => {
    setState((s) => ({ ...s, currentRole }));
  }, []);

  const setActiveEventId = useCallback((activeEventId: string) => {
    setState((s) => ({ ...s, activeEventId }));
  }, []);

  const setDraftEventForm = useCallback((patch: Partial<DraftEventForm>) => {
    setState((s) => ({ ...s, draftEventForm: { ...s.draftEventForm, ...patch } }));
  }, []);

  const resetDraftEventForm = useCallback(() => {
    setState((s) => ({ ...s, draftEventForm: DEFAULT_EVENT_DRAFT }));
  }, []);

  const canJoinEvent = useCallback(
    (ev: EventItem): { ok: boolean; reason?: string } => {
      if (!ev.published) {
        return { ok: false, reason: t('toast.reasonUnpublished') };
      }
      if (ev.ageRestriction === '18+' && state.profiles.volunteer.age < 18) {
        return {
          ok: false,
          reason: t('toast.reasonAge18', { age: state.profiles.volunteer.age }),
        };
      }
      if (ev.registered >= ev.max && !state.registeredEventIds.includes(ev.id)) {
        return { ok: false, reason: t('toast.reasonFull') };
      }
      return { ok: true };
    },
    [state.profiles.volunteer.age, state.registeredEventIds, t]
  );

  const registerForEvent = useCallback(
    (eventId: string): { ok: boolean; reason?: string } => {
      const ev = state.events.find((e) => e.id === eventId);
      if (!ev) return { ok: false, reason: t('toast.reasonNotFound') };
      const check = canJoinEvent(ev);
      if (!check.ok) return check;
      if (state.registeredEventIds.includes(eventId)) return { ok: true };

      const shortName = state.profiles.volunteer.shortName;
      const evLoc = localizeEvent(ev);
      setState((s) => ({
        ...s,
        registeredEventIds: [...s.registeredEventIds, eventId],
        events: s.events.map((item) =>
          item.id === eventId ? { ...item, registered: Math.min(item.max, item.registered + 1) } : item
        ),
        shifts: s.shifts.map((sh, idx) => {
          const isFirstForEvent = s.shifts.findIndex((x) => x.eventId === eventId) === idx;
          if (!isFirstForEvent || sh.volunteersList.includes(shortName)) return sh;
          return {
            ...sh,
            registered: Math.min(sh.max, sh.registered + 1),
            volunteersList: [...sh.volunteersList, shortName],
          };
        }),
      }));

      pushNotification(
        'coordinator',
        t('toast.notifNewJoinTitle', { name: shortName }),
        t('toast.notifNewJoinBody', { event: evLoc.title }),
        '/coordinator/team',
        'person_add'
      );
      return { ok: true };
    },
    [canJoinEvent, localizeEvent, pushNotification, state.events, state.profiles.volunteer.shortName, state.registeredEventIds, t]
  );

  const leaveEvent = useCallback(
    (eventId: string) => {
      const ev = state.events.find((e) => e.id === eventId);
      const shortName = state.profiles.volunteer.shortName;
      setState((s) => ({
        ...s,
        registeredEventIds: s.registeredEventIds.filter((id) => id !== eventId),
        confirmedEventIds: s.confirmedEventIds.filter((id) => id !== eventId),
        events: s.events.map((item) =>
          item.id === eventId ? { ...item, registered: Math.max(0, item.registered - 1) } : item
        ),
        shifts: s.shifts.map((sh) => {
          if (sh.eventId !== eventId || !sh.volunteersList.includes(shortName)) return sh;
          return {
            ...sh,
            registered: Math.max(0, sh.registered - 1),
            volunteersList: sh.volunteersList.filter((n) => n !== shortName),
          };
        }),
      }));
      if (ev) {
        pushNotification(
          'coordinator',
          t('toast.notifLeftTitle', { name: shortName }),
          t('toast.notifLeftBody', { event: localizeEvent(ev).title }),
          '/coordinator/replacement',
          'person_remove'
        );
      }
    },
    [localizeEvent, pushNotification, state.events, state.profiles.volunteer.shortName, t]
  );

  const toggleConfirmEvent = useCallback((eventId: string) => {
    setState((s) => {
      const exists = s.confirmedEventIds.includes(eventId);
      return {
        ...s,
        confirmedEventIds: exists
          ? s.confirmedEventIds.filter((id) => id !== eventId)
          : [...s.confirmedEventIds, eventId],
      };
    });
  }, []);

  const acceptFriend = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      friends: s.friends.map((f) =>
        f.id === id ? { ...f, status: 'friend', event: 'Valea Morilor cleanup' } : f
      ),
    }));
  }, []);

  const declineFriend = useCallback((id: string) => {
    setState((s) => ({ ...s, friends: s.friends.filter((f) => f.id !== id) }));
  }, []);

  const addFriendByName = useCallback((name: string) => {
    setState((s) => ({
      ...s,
      friends: [
        ...s.friends,
        { id: `f-${Date.now()}`, name, event: 'Shared invite sent', status: 'friend' },
      ],
    }));
  }, []);

  const setShareEventsWithFriends = useCallback((val: boolean) => {
    setState((s) => ({ ...s, shareEventsWithFriends: val }));
  }, []);

  const sendMessage = useCallback(
    (threadId: string, text: string, senderRole: 'volunteer' | 'coordinator') => {
      const time = formatCurrentTime();
      const senderName =
        senderRole === 'volunteer'
          ? state.profiles.volunteer.shortName
          : state.profiles.coordinator.shortName;

      const newMsg: ChatMessage = {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        senderRole,
        senderName,
        text,
        time,
      };

      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [threadId]: [...(s.messages[threadId] ?? []), newMsg],
        },
      }));

      // Shared canonical thread between active Volunteer (Artiom) & Coordinator (Irina):
      // Deliver real notification to the other role WITHOUT fabricating a fake overwrite!
      if (threadId === 'artiom') {
        if (senderRole === 'volunteer') {
          pushNotification(
            'coordinator',
            t('toast.notifMsgFromVol', { name: senderName }),
            text,
            '/coordinator/chat/artiom',
            'chat_bubble'
          );
        } else {
          pushNotification(
            'volunteer',
            t('toast.notifMsgFromCoord', { name: senderName }),
            text,
            '/volunteer/chat/coordinator',
            'chat_bubble'
          );
        }
        return;
      }

      // NPC demo threads ('lia' for volunteer, 'nina'/others for coordinator) get a realistic delayed reply
      setTimeout(() => {
        const replyRole: ChatMessage['senderRole'] =
          senderRole === 'volunteer' ? 'partner' : 'volunteer';
        const replyName =
          threadId === 'lia'
            ? 'Lia D.'
            : state.volunteers.find((v) => v.id === threadId)?.shortName ?? 'Nina P.';
        const replyText =
          threadId === 'lia'
            ? t('toast.npcLiaReply')
            : t('toast.npcNinaReply');

        setState((s) => ({
          ...s,
          messages: {
            ...s.messages,
            [threadId]: [
              ...(s.messages[threadId] ?? []),
              {
                id: `r-${Date.now()}`,
                senderRole: replyRole,
                senderName: replyName,
                text: replyText,
                time: formatCurrentTime(),
              },
            ],
          },
        }));
      }, 900);
    },
    [pushNotification, state.profiles.coordinator.shortName, state.profiles.volunteer.shortName, state.volunteers, t]
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback((audience: 'volunteer' | 'coordinator' | 'organizer') => {
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) =>
        n.audience === audience ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const updateNotificationChannels = useCallback(
    (role: UserRole, patch: Partial<NotificationChannels>) => {
      setState((s) => ({
        ...s,
        notificationChannels: {
          ...s.notificationChannels,
          [role]: { ...s.notificationChannels[role], ...patch },
        },
      }));
    },
    []
  );

  const setSplitHandoverTime = useCallback((splitHandoverTime: string) => {
    setState((s) => ({ ...s, splitHandoverTime }));
  }, []);

  const setSplitPartner = useCallback((splitPartner: string) => {
    setState((s) => ({ ...s, splitPartner }));
  }, []);

  const addEvent = useCallback((evt: Omit<EventItem, 'id' | 'mapPin'>): string => {
    const id = `evt-${Date.now()}`;
    const newEvt: EventItem = {
      ...evt,
      id,
      mapPin: { x: 46, y: 52, icon: 'volunteer_activism', color: '#00543B' },
    };
    const defaultShift: ShiftItem = {
      id: `s-${Date.now()}`,
      eventId: id,
      role: evt.role || 'Logistics',
      date: evt.dateShort,
      startDate: evt.dateShort + ' 2026',
      endDate: evt.dateShort + ' 2026',
      startTime: evt.timeRange.split('–')[0]?.trim() || '08:00',
      endTime: evt.timeRange.split('–')[1]?.trim() || '12:00',
      registered: evt.registered,
      min: evt.min,
      max: evt.max,
      coordinator: 'Irina Popa',
      task: evt.taskDescription,
      allowSplit: true,
      volunteersList: [],
    };
    setState((s) => ({
      ...s,
      events: [newEvt, ...s.events],
      shifts: [...s.shifts, defaultShift],
      activeEventId: id,
    }));
    return id;
  }, []);

  const updateEvent = useCallback((evt: EventItem) => {
    setState((s) => ({
      ...s,
      events: s.events.map((item) => (item.id === evt.id ? evt : item)),
    }));
  }, []);

  const toggleEventPublished = useCallback(
    (eventId: string) => {
      const target = state.events.find((e) => e.id === eventId);
      setState((s) => ({
        ...s,
        events: s.events.map((item) =>
          item.id === eventId ? { ...item, published: !item.published } : item
        ),
      }));
      if (target && !target.published) {
        pushNotification(
          'volunteer',
          `New event: ${target.title}`,
          `${target.dateShort} · ${target.timeRange} is now open`,
          `/volunteer/event/${target.id}`,
          'campaign'
        );
      }
    },
    [pushNotification, state.events]
  );

  const deleteEvent = useCallback((eventId: string) => {
    setState((s) => {
      const remainingEvents = s.events.filter((e) => e.id !== eventId);
      return {
        ...s,
        events: remainingEvents,
        shifts: s.shifts.filter((sh) => sh.eventId !== eventId),
        registeredEventIds: s.registeredEventIds.filter((id) => id !== eventId),
        confirmedEventIds: s.confirmedEventIds.filter((id) => id !== eventId),
        swapRequests: s.swapRequests.filter(
          (sw) => sw.fromEventId !== eventId && sw.targetEventId !== eventId
        ),
        activeEventId:
          s.activeEventId === eventId ? remainingEvents[0]?.id ?? '' : s.activeEventId,
      };
    });
  }, []);

  const updateShift = useCallback((shift: ShiftItem) => {
    setState((s) => ({
      ...s,
      shifts: s.shifts.map((item) => (item.id === shift.id ? shift : item)),
    }));
  }, []);

  const addShift = useCallback((shift: Omit<ShiftItem, 'id'>) => {
    setState((s) => ({
      ...s,
      shifts: [...s.shifts, { ...shift, id: `s-${Date.now()}` }],
    }));
  }, []);

  const deleteShift = useCallback((shiftId: string) => {
    setState((s) => ({
      ...s,
      shifts: s.shifts.filter((sh) => sh.id !== shiftId),
      swapRequests: s.swapRequests.filter((sw) => sw.fromShiftId !== shiftId),
    }));
  }, []);

  const toggleCoordinatorAssigned = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      coordinators: s.coordinators.map((c) =>
        c.id === id
          ? {
              ...c,
              assigned: !c.assigned,
              assignment: !c.assigned ? 'Logistics  ·  12:00 – 16:00' : 'Available all day',
            }
          : c
      ),
    }));
  }, []);

  const updateOrgAccessRequest = useCallback((id: string, status: 'Approved' | 'Declined') => {
    setState((s) => {
      const req = s.orgAccessRequests.find((r) => r.id === id);
      const nextCoords =
        status === 'Approved' && req && !s.coordinators.some((c) => c.name === req.name)
          ? [...s.coordinators, { id: `c-${Date.now()}`, name: req.name, assignment: 'Available all day', assigned: false }]
          : s.coordinators;
      return {
        ...s,
        orgAccessRequests: s.orgAccessRequests.map((r) => (r.id === id ? { ...r, status } : r)),
        coordinators: nextCoords,
      };
    });
  }, []);

  const updateAdminRequest = useCallback((id: string, status: 'Approved' | 'Rejected') => {
    setState((s) => ({
      ...s,
      adminRequests: s.adminRequests.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
  }, []);

  const assignVolunteerToShift = useCallback((shiftId: string, volunteerNameOrId: string) => {
    setState((s) => {
      const foundVol = s.volunteers.find(
        (v) => v.id === volunteerNameOrId || v.name === volunteerNameOrId || v.shortName === volunteerNameOrId
      );
      const shortName = foundVol ? foundVol.shortName : toShortName(volunteerNameOrId);
      const shift = s.shifts.find((sh) => sh.id === shiftId);
      return {
        ...s,
        shifts: s.shifts.map((sh) =>
          sh.id === shiftId && !sh.volunteersList.includes(shortName)
            ? {
                ...sh,
                registered: Math.min(sh.max, sh.registered + 1),
                volunteersList: [...sh.volunteersList, shortName],
              }
            : sh
        ),
        volunteers: foundVol && shift
          ? s.volunteers.map((v) =>
              v.id === foundVol.id
                ? {
                    ...v,
                    status: v.status === 'Available' ? 'Assigned' : v.status,
                    assignedShift: `${shift.date}  ·  ${shift.startTime} – ${shift.endTime}`,
                  }
                : v
            )
          : s.volunteers,
      };
    });
  }, []);

  const updateVolunteerAvailability = useCallback((volunteerId: string, slots: AvailabilitySlot[]) => {
    const formatted = formatAvailabilitySlots(slots);
    setState((s) => ({
      ...s,
      volunteers: s.volunteers.map((v) =>
        v.id === volunteerId
          ? { ...v, availabilitySlots: slots, availability: formatted }
          : v
      ),
      profiles:
        s.profiles.volunteer.id === volunteerId
          ? {
              ...s.profiles,
              volunteer: { ...s.profiles.volunteer, availabilitySlots: slots },
            }
          : s.profiles,
    }));
  }, []);

  const updateUserProfile = useCallback((role: UserRole, patch: Partial<UserProfile>) => {
    setState((s) => {
      const current = s.profiles[role];
      const name = patch.name ?? current.name;
      const nextProfile: UserProfile = {
        ...current,
        ...patch,
        name,
        shortName: toShortName(name),
      };
      const nextVolunteers =
        role === 'volunteer'
          ? s.volunteers.map((v) =>
              v.id === current.id
                ? {
                    ...v,
                    name: nextProfile.name,
                    shortName: nextProfile.shortName,
                    email: nextProfile.email,
                    phone: nextProfile.phone,
                    age: nextProfile.age,
                    preferredRole: nextProfile.preferredRole,
                    availabilitySlots: nextProfile.availabilitySlots,
                    availability: formatAvailabilitySlots(nextProfile.availabilitySlots),
                  }
                : v
            )
          : s.volunteers;
      return {
        ...s,
        profiles: { ...s.profiles, [role]: nextProfile },
        notificationChannels: {
          ...s.notificationChannels,
          [role]: { ...s.notificationChannels[role], emailAddress: nextProfile.email },
        },
        volunteers: nextVolunteers,
      };
    });
  }, []);

  const submitRoleSignup = useCallback(
    (payload: {
      role: 'volunteer' | 'organizer' | 'coordinator';
      name: string;
      email: string;
      password: string;
      age?: number;
      organization?: string;
      preferredRole?: string;
      availabilitySlots?: AvailabilitySlot[];
    }) => {
      const shortName = toShortName(payload.name);
      if (payload.role === 'volunteer') {
        const volId = `vol-${Date.now()}`;
        const slots = payload.availabilitySlots ?? [];
        const newProfile: UserProfile = {
          id: volId,
          name: payload.name,
          shortName,
          email: payload.email,
          phone: '+373 60 000 000',
          city: 'Chișinău',
          age: payload.age ?? 20,
          organization: 'Relay Community',
          preferredRole: payload.preferredRole || 'Logistics',
          availabilitySlots: slots,
        };
        const newVolunteer: VolunteerRecord = {
          id: volId,
          name: payload.name,
          shortName,
          email: payload.email,
          phone: '+373 60 000 000',
          age: payload.age ?? 20,
          availability: formatAvailabilitySlots(slots),
          availabilitySlots: slots,
          preferredRole: payload.preferredRole || 'Logistics',
          role: payload.preferredRole || 'Logistics',
          status: 'Available',
          hoursWorked: '0 h',
        };
        setState((s) => ({
          ...s,
          currentRole: 'volunteer',
          profiles: { ...s.profiles, volunteer: newProfile },
          accountPasswords: { ...s.accountPasswords, [payload.email.toLowerCase()]: payload.password },
          volunteers: [newVolunteer, ...s.volunteers],
        }));
      } else if (payload.role === 'organizer') {
        const orgName = payload.organization || `${payload.name} Org`;
        const req: OrganizerAdminRequest = {
          id: `org-${Date.now()}`,
          orgName,
          contactName: payload.name,
          city: 'Chișinău',
          submittedLabel: 'Just now',
          summary: `${payload.name} · Chișinău · Submitted just now · Pending verification`,
          regId: `MD-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          domain: payload.email.split('@')[1] ?? 'organization.org',
          orgType: 'Community organization',
          email: payload.email,
          phone: '+373 69 000 000',
          plannedActivity: 'Volunteer shifts and community events in Chișinău.',
          status: 'Pending',
        };
        setState((s) => ({
          ...s,
          accountPasswords: { ...s.accountPasswords, [payload.email.toLowerCase()]: payload.password },
          adminRequests: [req, ...s.adminRequests],
        }));
      } else {
        const req: AccessRequest = {
          id: `ar-${Date.now()}`,
          name: payload.name,
          role: 'Coordinator',
          email: payload.email,
          organization: payload.organization || 'Relay Chișinău',
          status: 'Pending',
        };
        setState((s) => ({
          ...s,
          accountPasswords: { ...s.accountPasswords, [payload.email.toLowerCase()]: payload.password },
          orgAccessRequests: [req, ...s.orgAccessRequests],
        }));
      }
    },
    []
  );

  const resetPassword = useCallback((email: string, newPassword: string) => {
    setState((s) => ({
      ...s,
      accountPasswords: { ...s.accountPasswords, [email.toLowerCase()]: newPassword },
    }));
  }, []);

  const createShiftSwap = useCallback(
    (payload: {
      fromEventId: string;
      targetEventId: string;
      targetVolunteerName: string;
      mode: 'direct' | 'open';
    }) => {
      const fromShift = state.shifts.find((sh) => sh.eventId === payload.fromEventId);
      const fromEvt = state.events.find((e) => e.id === payload.fromEventId);
      const newSwap: ShiftSwapRequest = {
        id: `sw-${Date.now()}`,
        fromVolunteerId: state.profiles.volunteer.id,
        fromVolunteerName: state.profiles.volunteer.shortName,
        fromEventId: payload.fromEventId,
        fromShiftId: fromShift?.id ?? 's1',
        targetVolunteerName: payload.mode === 'open' ? 'Open board' : payload.targetVolunteerName,
        targetEventId: payload.targetEventId,
        mode: payload.mode,
        status: 'Pending',
        createdAt: formatCurrentTime(),
        incoming: false,
      };
      setState((s) => ({ ...s, swapRequests: [newSwap, ...s.swapRequests] }));
      pushNotification(
        'coordinator',
        `Shift swap requested`,
        `${state.profiles.volunteer.shortName} · ${fromEvt?.title ?? 'Shift'}`,
        '/coordinator/team',
        'swap_horiz'
      );
    },
    [pushNotification, state.events, state.profiles.volunteer.id, state.profiles.volunteer.shortName, state.shifts]
  );

  const respondToShiftSwap = useCallback(
    (swapId: string, status: 'Accepted' | 'Declined') => {
      const sw = state.swapRequests.find((r) => r.id === swapId);
      setState((s) => {
        if (!sw || status !== 'Accepted') {
          return {
            ...s,
            swapRequests: s.swapRequests.map((r) => (r.id === swapId ? { ...r, status } : r)),
          };
        }
        const nextRegistered = Array.from(
          new Set([
            ...s.registeredEventIds.filter((id) => id !== sw.targetEventId),
            sw.fromEventId,
          ])
        );
        return {
          ...s,
          registeredEventIds: nextRegistered,
          swapRequests: s.swapRequests.map((r) => (r.id === swapId ? { ...r, status } : r)),
        };
      });
      if (sw && status === 'Accepted') {
        pushNotification(
          'coordinator',
          `Shift swap accepted`,
          `${state.profiles.volunteer.shortName} swapped with ${sw.fromVolunteerName}`,
          '/coordinator/team',
          'swap_horiz'
        );
      }
    },
    [pushNotification, state.profiles.volunteer.shortName, state.swapRequests]
  );

  const cancelShiftSwap = useCallback((swapId: string) => {
    setState((s) => ({
      ...s,
      swapRequests: s.swapRequests.map((r) =>
        r.id === swapId ? { ...r, status: 'Cancelled' } : r
      ),
    }));
  }, []);

  const markAttendance = useCallback((volunteerId: string, status: AttendanceStatus) => {
    setState((s) => {
      const now = formatCurrentTime();
      const target = s.volunteers.find((v) => v.id === volunteerId);
      if (!target) return s;
      return {
        ...s,
        volunteers: s.volunteers.map((v) => {
          if (v.id !== volunteerId) return v;
          if (status === 'Present') {
            return { ...v, status, checkIn: v.checkIn ?? now, checkOut: undefined };
          }
          if (status === 'Checked out') {
            return {
              ...v,
              status,
              checkIn: v.checkIn ?? '08:00',
              checkOut: now,
              hoursWorked: v.hoursWorked === '0 h' ? '3 h 47 min' : v.hoursWorked,
            };
          }
          return { ...v, status: 'Expected', checkIn: undefined, checkOut: undefined };
        }),
        lastScannedVolunteer: {
          name: target.shortName,
          role: target.role,
          arrival: target.checkIn ?? now,
          departure: status === 'Checked out' ? now : undefined,
          hours: status === 'Checked out' ? '3 h 47 min' : undefined,
        },
      };
    });
  }, []);

  const checkInVolunteer = useCallback(
    (volunteerId?: string) => {
      const target =
        state.volunteers.find((v) => v.id === volunteerId) ??
        state.volunteers.find((v) => v.status === 'Expected') ??
        state.volunteers[0];
      if (target) markAttendance(target.id, 'Present');
    },
    [markAttendance, state.volunteers]
  );

  const checkOutVolunteer = useCallback(
    (volunteerId?: string) => {
      const target =
        state.volunteers.find((v) => v.id === volunteerId) ??
        state.volunteers.find((v) => v.status === 'Present') ??
        state.volunteers[0];
      if (target) markAttendance(target.id, 'Checked out');
    },
    [markAttendance, state.volunteers]
  );

  const setAutoAssignRules = useCallback((patch: Partial<AutoAssignRules>) => {
    setState((s) => ({ ...s, autoAssignRules: { ...s.autoAssignRules, ...patch } }));
  }, []);

  const computeAutoAssignPlan = useCallback(
    (eventId: string): AutoAssignPlan => {
      const ev = state.events.find((e) => e.id === eventId) ?? state.events[0];
      const rules = state.autoAssignRules;
      const eventShifts = state.shifts.filter((sh) => sh.eventId === ev.id);
      const assignments: AutoAssignPlanItem[] = [];
      const skipped: AutoAssignSkippedItem[] = [];
      const assignedVolIds = new Set<string>();

      const candidates = state.volunteers.filter((v) => v.status === 'Available');

      // Track volunteers skipped due to missing availability or age restriction
      for (const vol of candidates) {
        if (rules.fullAvailability && vol.availabilitySlots.length === 0) {
          skipped.push({
            volunteerId: vol.id,
            volunteerName: vol.name,
            reason: t('toast.skipNoAvail'),
          });
          continue;
        }
        if (ev.ageRestriction === '18+' && vol.age < 18) {
          skipped.push({
            volunteerId: vol.id,
            volunteerName: vol.name,
            reason: t('toast.skipUnder18', { age: vol.age }),
          });
          continue;
        }

        // Order shifts: understaffed first if minimumFirst enabled
        const orderedShifts = [...eventShifts].sort((a, b) => {
          if (!rules.minimumFirst) return 0;
          const gapA = a.min - a.registered;
          const gapB = b.min - b.registered;
          return gapB - gapA;
        });

        for (const shift of orderedShifts) {
          if (assignedVolIds.has(vol.id)) break;
          if (rules.respectCapacity && shift.registered >= shift.max) continue;
          if (shift.volunteersList.includes(vol.shortName)) continue;

          const shiftDay = dayFromDate(shift.date);
          const sStart = timeToMinutes(shift.startTime);
          const sEnd = timeToMinutes(shift.endTime);

          const matchedSlot = vol.availabilitySlots.find(
            (sl) =>
              (sl.day === shiftDay || sl.day === 'Any') &&
              timeToMinutes(sl.from) <= sStart &&
              timeToMinutes(sl.until) >= sEnd
          );

          const slotMatches = !rules.fullAvailability || Boolean(matchedSlot);
          if (!slotMatches) continue;

          const roleMatch =
            !rules.preferredRoles ||
            vol.preferredRole === 'Any role' ||
            vol.preferredRole === shift.role;

          if (!roleMatch && orderedShifts.length > 1) continue;

          const slotInfo = matchedSlot ?? vol.availabilitySlots[0];
          assignments.push({
            shiftId: shift.id,
            shiftLabel: `${translateShiftRole(shift.role)} (${shift.startTime}–${shift.endTime})`,
            volunteerId: vol.id,
            volunteerName: vol.name,
            reason: roleMatch
              ? t('toast.autoReasonPref', {
                  role: translateShiftRole(vol.preferredRole),
                  day: translateDay(slotInfo?.day ?? shiftDay),
                  from: slotInfo?.from ?? shift.startTime,
                  until: slotInfo?.until ?? shift.endTime,
                })
              : t('toast.autoReasonAvail', {
                  day: translateDay(slotInfo?.day ?? shiftDay),
                  from: slotInfo?.from ?? shift.startTime,
                  until: slotInfo?.until ?? shift.endTime,
                }),
          });
          assignedVolIds.add(vol.id);
        }
      }

      const shortShifts = eventShifts
        .map((sh) => {
          const added = assignments.filter((a) => a.shiftId === sh.id).length;
          return {
            shiftId: sh.id,
            role: sh.role,
            time: `${sh.date}, ${sh.startTime} – ${sh.endTime}`,
            registered: sh.registered + added,
            min: sh.min,
            max: sh.max,
          };
        })
        .filter((s) => s.registered < s.min);

      return { eventId: ev.id, assignments, skipped, shortShifts };
    },
    [state.autoAssignRules, state.events, state.shifts, state.volunteers, t, translateDay, translateShiftRole]
  );

  const applyAutoAssignPlan = useCallback(
    (plan: AutoAssignPlan) => {
      plan.assignments.forEach((a) => {
        assignVolunteerToShift(a.shiftId, a.volunteerId);
      });
      if (plan.assignments.length > 0) {
        pushNotification(
          'organizer',
          t('autoAssign.title'),
          t('toast.autoAssignApplied', { n: plan.assignments.length }),
          '/organizer/shifts',
          'auto_awesome'
        );
        showToast(t('toast.autoAssignApplied', { n: plan.assignments.length }));
      }
    },
    [assignVolunteerToShift, pushNotification, showToast, t]
  );

  const setSchedulePublished = useCallback((schedulePublished: boolean) => {
    setState((s) => ({ ...s, schedulePublished }));
  }, []);

  const setOrgNotifPref = useCallback((key: string, val: boolean) => {
    setState((s) => ({ ...s, orgNotifPrefs: { ...s.orgNotifPrefs, [key]: val } }));
  }, []);

  const setCoordNotifPref = useCallback((key: string, val: boolean) => {
    setState((s) => ({ ...s, coordNotifPrefs: { ...s.coordNotifPrefs, [key]: val } }));
  }, []);

  const setVolReminderPref = useCallback((key: string, val: boolean) => {
    setState((s) => ({ ...s, volReminderPrefs: { ...s.volReminderPrefs, [key]: val } }));
  }, []);

  const setReplacementStatus = useCallback((replacementStatus: PersistedState['replacementStatus']) => {
    setState((s) => ({ ...s, replacementStatus }));
  }, []);

  const scanIncomingVolunteer = useCallback(() => {
    setState((s) => ({
      ...s,
      handoverIncoming: s.handoverIncoming.map((p, idx) =>
        idx === s.handoverIncoming.length - 1 ? { ...p, status: 'Present' } : p
      ),
    }));
  }, []);

  const setHandoverExtended = useCallback((handoverExtended: boolean) => {
    setState((s) => ({ ...s, handoverExtended }));
  }, []);

  const setHandoverComplete = useCallback((handoverComplete: boolean) => {
    setState((s) => ({ ...s, handoverComplete }));
  }, []);

  const setHandoverInvited = useCallback((handoverInvited: boolean) => {
    setState((s) => ({ ...s, handoverInvited }));
  }, []);

  const setDraftLocation = useCallback((draftLocation: PersistedState['draftLocation']) => {
    setState((s) => ({ ...s, draftLocation }));
  }, []);

  const exportMyData = useCallback(
    (role: UserRole) => {
      const profile = state.profiles[role];
      const payload = {
        exportedAt: new Date().toISOString(),
        role,
        profile,
        notificationChannels: state.notificationChannels[role],
        registeredEvents:
          role === 'volunteer'
            ? state.events.filter((e) => state.registeredEventIds.includes(e.id))
            : undefined,
        swapRequests: role === 'volunteer' ? state.swapRequests : undefined,
        friends: role === 'volunteer' ? state.friends : undefined,
        messages: state.messages,
        notifications: state.notifications.filter((n) => n.audience === role),
      };
      downloadJsonFile(`relay-my-data-${role}.json`, payload);
      showToast(t('toast.dataExported'));
    },
    [showToast, state.events, state.friends, state.messages, state.notificationChannels, state.notifications, state.profiles, state.registeredEventIds, state.swapRequests, t]
  );

  const deleteMyAccount = useCallback(
    (role: UserRole) => {
      const profile = state.profiles[role];
      setState((s) => {
        if (role === 'volunteer') {
          return {
            ...s,
            volunteers: s.volunteers.filter((v) => v.id !== profile.id),
            shifts: s.shifts.map((sh) => ({
              ...sh,
              volunteersList: sh.volunteersList.filter((n) => n !== profile.shortName),
              registered: sh.volunteersList.includes(profile.shortName)
                ? Math.max(0, sh.registered - 1)
                : sh.registered,
            })),
            registeredEventIds: [],
            confirmedEventIds: [],
            friends: [],
            swapRequests: s.swapRequests.filter((sw) => sw.fromVolunteerId !== profile.id),
            profiles: { ...s.profiles, volunteer: INITIAL_PROFILES.volunteer },
          };
        }
        return {
          ...s,
          profiles: { ...s.profiles, [role]: INITIAL_PROFILES[role] },
        };
      });
      showToast(t('toast.accountDeleted'));
    },
    [showToast, state.profiles, t]
  );

  const resetDemo = useCallback(() => {
    setState(DEFAULT_STATE);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Demo state reset');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        ...state,
        toastMessage,
        showToast,
        setCurrentRole,
        setActiveEventId,
        setDraftEventForm,
        resetDraftEventForm,
        canJoinEvent,
        registerForEvent,
        leaveEvent,
        toggleConfirmEvent,
        acceptFriend,
        declineFriend,
        addFriendByName,
        setShareEventsWithFriends,
        sendMessage,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        updateNotificationChannels,
        setSplitHandoverTime,
        setSplitPartner,
        addEvent,
        updateEvent,
        toggleEventPublished,
        deleteEvent,
        updateShift,
        addShift,
        deleteShift,
        toggleCoordinatorAssigned,
        updateOrgAccessRequest,
        updateAdminRequest,
        assignVolunteerToShift,
        updateVolunteerAvailability,
        updateUserProfile,
        submitRoleSignup,
        resetPassword,
        createShiftSwap,
        respondToShiftSwap,
        cancelShiftSwap,
        markAttendance,
        checkInVolunteer,
        checkOutVolunteer,
        setAutoAssignRules,
        computeAutoAssignPlan,
        applyAutoAssignPlan,
        setSchedulePublished,
        setOrgNotifPref,
        setCoordNotifPref,
        setVolReminderPref,
        setReplacementStatus,
        scanIncomingVolunteer,
        setHandoverExtended,
        setHandoverComplete,
        setHandoverInvited,
        setDraftLocation,
        exportMyData,
        deleteMyAccount,
        resetDemo,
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
