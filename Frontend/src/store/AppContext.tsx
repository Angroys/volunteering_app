import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AccessRequest,
  ChatMessage,
  CoordinatorRecord,
  EventItem,
  FriendItem,
  INITIAL_ADMIN_REQUESTS,
  INITIAL_COORDINATORS,
  INITIAL_EVENTS,
  INITIAL_FRIENDS,
  INITIAL_MESSAGES,
  INITIAL_ORG_ACCESS_REQUESTS,
  INITIAL_SHIFTS,
  INITIAL_VOLUNTEERS,
  INCOMING_TEAM_INITIAL,
  OrganizerAdminRequest,
  ShiftItem,
  UserRole,
  VolunteerRecord,
} from '../data/mockData';

interface PersistedState {
  currentRole: UserRole;
  events: EventItem[];
  shifts: ShiftItem[];
  volunteers: VolunteerRecord[];
  coordinators: CoordinatorRecord[];
  orgAccessRequests: AccessRequest[];
  adminRequests: OrganizerAdminRequest[];
  registeredEventIds: string[];
  confirmedShift: boolean;
  friends: FriendItem[];
  shareEventsWithFriends: boolean;
  messages: Record<string, ChatMessage[]>;
  splitHandoverTime: string;
  splitPartner: string;
  schedulePublished: boolean;
  orgNotifPrefs: Record<string, boolean>;
  coordNotifPrefs: Record<string, boolean>;
  volReminderPrefs: Record<string, boolean>;
  replacementStatus: 'idle' | 'invited' | 'accepted' | 'checked-in';
  handoverIncoming: { name: string; status: 'Present' | 'Expected' }[];
  handoverExtended: boolean;
  handoverComplete: boolean;
  handoverInvited: boolean;
  draftLocation: { street: string; landmark: string; x: number; y: number };
  lastScannedVolunteer: { name: string; role: string; arrival: string; departure?: string; hours?: string };
}

const DEFAULT_STATE: PersistedState = {
  currentRole: 'volunteer',
  events: INITIAL_EVENTS,
  shifts: INITIAL_SHIFTS,
  volunteers: INITIAL_VOLUNTEERS,
  coordinators: INITIAL_COORDINATORS,
  orgAccessRequests: INITIAL_ORG_ACCESS_REQUESTS,
  adminRequests: INITIAL_ADMIN_REQUESTS,
  registeredEventIds: ['valea-morilor'],
  confirmedShift: false,
  friends: INITIAL_FRIENDS,
  shareEventsWithFriends: true,
  messages: INITIAL_MESSAGES,
  splitHandoverTime: '10:00',
  splitPartner: 'Lia D.',
  schedulePublished: false,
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
  replacementStatus: 'idle',
  handoverIncoming: INCOMING_TEAM_INITIAL,
  handoverExtended: false,
  handoverComplete: false,
  handoverInvited: false,
  draftLocation: { street: 'Str. Alexei Mateevici', landmark: 'Main stairs', x: 28, y: 45 },
  lastScannedVolunteer: { name: 'Ana M.', role: 'Logistics', arrival: '08:00', departure: '11:47', hours: '3 h 47 min' },
};

const STORAGE_KEY = 'relay-mobile-state-v1';

interface AppContextValue extends PersistedState {
  toastMessage: string | null;
  showToast: (msg: string) => void;
  setCurrentRole: (role: UserRole) => void;
  registerForEvent: (eventId: string) => void;
  toggleConfirmShift: () => void;
  acceptFriend: (id: string) => void;
  declineFriend: (id: string) => void;
  addFriendByName: (name: string) => void;
  setShareEventsWithFriends: (val: boolean) => void;
  sendMessage: (threadId: string, text: string) => void;
  setSplitHandoverTime: (time: string) => void;
  setSplitPartner: (name: string) => void;
  addEvent: (evt: Omit<EventItem, 'id' | 'mapPin'>) => void;
  updateShift: (shift: ShiftItem) => void;
  addShift: (shift: Omit<ShiftItem, 'id'>) => void;
  toggleCoordinatorAssigned: (id: string) => void;
  updateOrgAccessRequest: (id: string, status: 'Approved' | 'Declined') => void;
  updateAdminRequest: (id: string, status: 'Approved' | 'Rejected') => void;
  assignVolunteerToShift: (shiftId: string, name: string) => void;
  checkInVolunteer: (volunteerId?: string) => void;
  checkOutVolunteer: (volunteerId?: string) => void;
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
  resetDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STATE,
          ...parsed,
          messages: { ...DEFAULT_STATE.messages, ...(parsed.messages ?? {}) },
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
      // ignore
    }
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const setCurrentRole = useCallback((currentRole: UserRole) => {
    setState((s) => ({ ...s, currentRole }));
  }, []);

  const registerForEvent = useCallback((eventId: string) => {
    setState((s) => {
      if (s.registeredEventIds.includes(eventId)) return s;
      return {
        ...s,
        registeredEventIds: [...s.registeredEventIds, eventId],
        events: s.events.map((ev) =>
          ev.id === eventId && ev.registered < ev.max
            ? { ...ev, registered: ev.registered + 1 }
            : ev
        ),
      };
    });
  }, []);

  const toggleConfirmShift = useCallback(() => {
    setState((s) => ({ ...s, confirmedShift: !s.confirmedShift }));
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

  const sendMessage = useCallback((threadId: string, text: string) => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newMsg: ChatMessage = { id: `m-${Date.now()}`, sender: 'me', text, time };
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [threadId]: [...(s.messages[threadId] ?? []), newMsg],
      },
    }));

    // Simulated reply for lively chat demo
    setTimeout(() => {
      const replyText =
        threadId === 'irina'
          ? 'Got it! I’ll meet you near the main stairs.'
          : threadId === 'lia'
          ? 'Sounds great, see you there!'
          : 'Thanks for letting me know! I’m almost at the main stairs.';
      const replyTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(
        new Date().getMinutes()
      ).padStart(2, '0')}`;
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [threadId]: [
            ...(s.messages[threadId] ?? []),
            { id: `r-${Date.now()}`, sender: 'them', text: replyText, time: replyTime },
          ],
        },
      }));
    }, 1050);
  }, []);

  const setSplitHandoverTime = useCallback((splitHandoverTime: string) => {
    setState((s) => ({ ...s, splitHandoverTime }));
  }, []);

  const setSplitPartner = useCallback((splitPartner: string) => {
    setState((s) => ({ ...s, splitPartner }));
  }, []);

  const addEvent = useCallback((evt: Omit<EventItem, 'id' | 'mapPin'>) => {
    const newEvt: EventItem = {
      ...evt,
      id: `evt-${Date.now()}`,
      mapPin: { x: 46, y: 52, icon: 'volunteer_activism', color: '#00543B' },
    };
    setState((s) => ({ ...s, events: [newEvt, ...s.events] }));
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
    setState((s) => ({
      ...s,
      orgAccessRequests: s.orgAccessRequests.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
  }, []);

  const updateAdminRequest = useCallback((id: string, status: 'Approved' | 'Rejected') => {
    setState((s) => ({
      ...s,
      adminRequests: s.adminRequests.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
  }, []);

  const assignVolunteerToShift = useCallback((shiftId: string, name: string) => {
    const parts = name.split(' ');
    const shortName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : name;
    setState((s) => ({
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
    }));
  }, []);

  const checkInVolunteer = useCallback((volunteerId?: string) => {
    setState((s) => {
      const target =
        s.volunteers.find((v) => v.id === volunteerId) ??
        s.volunteers.find((v) => v.status === 'Expected') ??
        s.volunteers[0];
      return {
        ...s,
        volunteers: s.volunteers.map((v) =>
          v.id === target.id ? { ...v, status: 'Present', checkIn: '08:00' } : v
        ),
        lastScannedVolunteer: {
          name: target.shortName,
          role: target.role,
          arrival: '08:00',
        },
      };
    });
  }, []);

  const checkOutVolunteer = useCallback((volunteerId?: string) => {
    setState((s) => {
      const target =
        s.volunteers.find((v) => v.id === volunteerId) ??
        s.volunteers.find((v) => v.status === 'Present') ??
        s.volunteers[0];
      return {
        ...s,
        volunteers: s.volunteers.map((v) =>
          v.id === target.id
            ? {
                ...v,
                status: 'Checked out',
                checkIn: v.checkIn ?? '08:00',
                checkOut: '11:47',
                hoursWorked: '3 h 47 min',
              }
            : v
        ),
        lastScannedVolunteer: {
          name: target.shortName,
          role: target.role,
          arrival: target.checkIn ?? '08:00',
          departure: '11:47',
          hours: '3 h 47 min',
        },
      };
    });
  }, []);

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
        registerForEvent,
        toggleConfirmShift,
        acceptFriend,
        declineFriend,
        addFriendByName,
        setShareEventsWithFriends,
        sendMessage,
        setSplitHandoverTime,
        setSplitPartner,
        addEvent,
        updateShift,
        addShift,
        toggleCoordinatorAssigned,
        updateOrgAccessRequest,
        updateAdminRequest,
        assignVolunteerToShift,
        checkInVolunteer,
        checkOutVolunteer,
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
