import type { Slot } from '../lib/format';

export type UserRole = 'volunteer' | 'coordinator' | 'organizer' | 'admin';

export const HOME: Record<UserRole, string> = {
  volunteer: '/volunteer',
  coordinator: '/coordinator',
  organizer: '/organizer',
  admin: '/admin',
};

export interface ShiftItem {
  id: string;
  eventId: string;
  eventTitle: string;
  role: string;
  date: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  startsAt: string | null;
  endsAt: string | null;
  ended: boolean;
  registered: number;
  min: number;
  /** For drawing bars. When `capped` is false the shift has no limit. */
  max: number;
  capped: boolean;
  full: boolean;
  coordinator: string;
  coordinatorId: string | null;
  task: string;
  allowSplit: boolean;
  volunteersList: string[];
}

export interface EventItem {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  /** The caller may manage it. */
  mine: boolean;
  ended: boolean;
  startsAt: string;
  startDate: string;
  endDate: string;
  dateShort: string;
  city: string;
  street: string;
  landmark: string;
  meetingPoint: string;
  description: string;
  image: string;
  /** As stored, for the edit form. */
  photo: string;
  /** More photos, as stored. */
  photos: string[];
  registered: number;
  min: number;
  max: number;
  missing: number;
  minAge: number | null;
  ageRestriction?: string;
  shiftsCovered: number;
  totalShifts: number;
  shifts: ShiftItem[];
  mapPin: { x: number; y: number; icon: string; color: string };
  lat: number | null;
  lng: number | null;
}

export type TeamStatus = 'Expected' | 'Present' | 'Late' | 'Absent' | 'Checked out';

export interface TeamMember {
  shiftId: string;
  id: string;
  name: string;
  shortName: string;
  status: TeamStatus;
  confirmed: boolean;
  checkIn: string | null;
  checkOut: string | null;
  minutes: number;
  /** Set when two people share the spot: the part this one does. */
  part: string | null;
}

export interface VolunteerRecord {
  id: string;
  name: string;
  shortName: string;
  email: string;
  phone: string;
  age: string;
  slots: Slot[];
  availability: string;
  availabilityRaw: string | null;
  needsReview: boolean;
  minutes: number;
  shifts: ShiftItem[];
}

export interface CoordinatorRecord {
  id: string;
  name: string;
  shifts: ShiftItem[];
}

export interface AccessRequest {
  id: string;
  name: string;
  role: 'coordinator' | 'organizer';
  email: string;
  organization: string;
  submitted: string;
  status: 'Pending' | 'Approved' | 'Declined';
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  time: string;
}

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  shiftId: string | null;
  time: string;
  unread: boolean;
}

export interface MyAssignment {
  shift: ShiftItem;
  confirmed: boolean;
  checkIn: string | null;
  checkOut: string | null;
  minutes: number;
  /** Set when two people share the spot: the part this one does. */
  part: string | null;
}

export interface SwapRecord {
  id: string;
  mine: boolean;
  from: string;
  to: string;
  requester: string;
  partner: string;
  status: 'Pending' | 'Accepted' | 'Declined' | 'Cancelled';
}

export interface Me {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  phone: string;
  age: number | null;
  slots: Slot[];
  shortName: string;
  role: UserRole;
  email: string;
  accessRequest: { role: string; status: string } | null;
}

export interface Friend {
  id: string;
  name: string;
  status: 'accepted' | 'pending';
  shares: boolean;
  shifts: { event_id: string; shift_id: string; event: string; task: string | null; starts_at: string }[];
}

export interface SplitRecord {
  /** Null once both agreed. */
  id: string | null;
  mine: boolean;
  shared: boolean;
  other: string;
  handover: string;
  shiftId: string;
  title: string;
  when: string;
}

/** A volunteer asking to be let onto an event. */
export interface JoinRequest {
  id: string;
  shift: ShiftItem;
  name: string;
  email: string;
  age: number | null;
  asked: string;
}

export interface ImportMatch {
  imported: string;
  imported_name: string;
  account: string;
  account_name: string;
  email: string;
}
