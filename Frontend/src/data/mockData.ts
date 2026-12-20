export type UserRole = 'volunteer' | 'organizer' | 'coordinator' | 'admin';

export interface AvailabilitySlot {
  id: string;
  day: string;
  from: string;
  until: string;
}

export interface UserProfile {
  id: string;
  name: string;
  shortName: string;
  email: string;
  phone: string;
  city: string;
  age: number;
  organization: string;
  preferredRole: string;
  availabilitySlots: AvailabilitySlot[];
}

export interface EventItem {
  id: string;
  title: string;
  dateShort: string;
  timeRange: string;
  duration: string;
  city: string;
  meetingPoint: string;
  street: string;
  landmark: string;
  role: string;
  taskDescription: string;
  image: string;
  registered: number;
  min: number;
  max: number;
  published: boolean;
  ageRestriction?: string;
  withFriends?: boolean;
  shiftsCovered?: number;
  totalShifts?: number;
  mapPin: { x: number; y: number; icon: string; color: string };
}

export interface ShiftItem {
  id: string;
  eventId: string;
  role: string;
  date: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  registered: number;
  min: number;
  max: number;
  coordinator: string;
  task: string;
  allowSplit: boolean;
  volunteersList: string[];
}

export type AttendanceStatus = 'Present' | 'Expected' | 'Checked out';

export interface VolunteerRecord {
  id: string;
  name: string;
  shortName: string;
  email: string;
  phone: string;
  age: number;
  availability: string;
  availabilitySlots: AvailabilitySlot[];
  preferredRole: string;
  role: string;
  status: AttendanceStatus | 'Assigned' | 'Available' | 'Overlap' | 'Outside shift';
  checkIn?: string;
  checkOut?: string;
  hoursWorked: string;
  assignedShift?: string;
}

export interface CoordinatorRecord {
  id: string;
  name: string;
  assignment: string;
  assigned: boolean;
}

export interface AccessRequest {
  id: string;
  name: string;
  role: 'Coordinator' | 'Organizer';
  email: string;
  organization?: string;
  status: 'Pending' | 'Approved' | 'Declined';
}

export interface OrganizerAdminRequest {
  id: string;
  orgName: string;
  contactName: string;
  city: string;
  submittedLabel: string;
  summary: string;
  regId: string;
  domain: string;
  orgType: string;
  email: string;
  phone: string;
  plannedActivity: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface ChatMessage {
  id: string;
  senderRole: 'volunteer' | 'coordinator' | 'partner';
  senderName: string;
  text: string;
  time: string;
}

export interface AppNotification {
  id: string;
  audience: 'volunteer' | 'coordinator' | 'organizer';
  title: string;
  body: string;
  time: string;
  read: boolean;
  icon: string;
  to: string;
}

export interface ShiftSwapRequest {
  id: string;
  fromVolunteerId: string;
  fromVolunteerName: string;
  fromEventId: string;
  fromShiftId: string;
  targetVolunteerName: string;
  targetEventId: string;
  mode: 'direct' | 'open';
  status: 'Pending' | 'Accepted' | 'Declined' | 'Cancelled';
  createdAt: string;
  incoming?: boolean;
}

export interface NotificationChannels {
  inApp: boolean;
  push: boolean;
  email: boolean;
  emailAddress: string;
}

export interface FriendItem {
  id: string;
  name: string;
  event: string;
  status: 'friend' | 'pending';
}

export interface CertificateItem {
  id: string;
  title: string;
  subtitle: string;
  earned: boolean;
  progressPct: number;
}

export const INITIAL_PROFILES: Record<UserRole, UserProfile> = {
  volunteer: {
    id: 'artiom',
    name: 'Artiom Cuciuc',
    shortName: 'Artiom C.',
    email: 'volunteer@example.com',
    phone: '+373 69 554 210',
    city: 'Chișinău',
    age: 23,
    organization: 'Relay Community',
    preferredRole: 'Logistics',
    availabilitySlots: [
      { id: 'av-artiom-1', day: 'Sat', from: '08:00', until: '16:00' },
      { id: 'av-artiom-2', day: 'Sun', from: '12:00', until: '20:00' },
    ],
  },
  organizer: {
    id: 'alex-popa',
    name: 'Alex Popa',
    shortName: 'Alex P.',
    email: 'organizer@example.com',
    phone: '+373 68 100 220',
    city: 'Chișinău',
    age: 31,
    organization: 'Relay Chișinău',
    preferredRole: 'Lead organizer',
    availabilitySlots: [],
  },
  coordinator: {
    id: 'irina-popa',
    name: 'Irina Popa',
    shortName: 'Irina P.',
    email: 'coordinator@example.com',
    phone: '+373 69 300 440',
    city: 'Chișinău',
    age: 28,
    organization: 'Relay Chișinău',
    preferredRole: 'Logistics',
    availabilitySlots: [],
  },
  admin: {
    id: 'platform-admin',
    name: 'Platform Admin',
    shortName: 'Admin',
    email: 'admin@relay.example',
    phone: '+373 60 000 001',
    city: 'Chișinău',
    age: 34,
    organization: 'Relay Governance',
    preferredRole: 'Administrator',
    availabilitySlots: [],
  },
};

export const INITIAL_EVENTS: EventItem[] = [
  {
    id: 'valea-morilor',
    title: 'Valea Morilor cleanup',
    dateShort: 'Sat, 19 Dec',
    timeRange: '08:00 – 12:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: 'Main stairs · Str. Alexei Mateevici, Chișinău',
    street: 'Str. Alexei Mateevici',
    landmark: 'Main stairs',
    role: 'Logistics',
    taskDescription:
      'Hand out gloves and bags at the stairs. Bring filled bags to the collection point by the lake.',
    image: '/images/valea-morilor.png',
    registered: 7,
    min: 10,
    max: 15,
    published: true,
    withFriends: true,
    shiftsCovered: 3,
    totalShifts: 4,
    mapPin: { x: 23, y: 38, icon: 'eco', color: '#00543B' },
  },
  {
    id: 'food-drive',
    title: 'Community food drive',
    dateShort: 'Sun, 20 Dec',
    timeRange: '12:00 – 16:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: 'Central entrance · Bd. Ștefan cel Mare',
    street: 'Bd. Ștefan cel Mare',
    landmark: 'Central entrance',
    role: 'Distribution',
    taskDescription:
      'Sort fresh produce crates, pack family boxes, and assist visitors at the pickup counter.',
    image: '/images/food-drive.png',
    registered: 9,
    min: 8,
    max: 12,
    published: true,
    withFriends: true,
    shiftsCovered: 2,
    totalShifts: 2,
    mapPin: { x: 78, y: 49, icon: 'shopping_cart', color: '#102D24' },
  },
  {
    id: 'evening-park',
    title: 'Evening park crew',
    dateShort: 'Sun, 20 Dec',
    timeRange: '16:00 – 20:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: 'Cathedral Park · Arch side',
    street: 'Str. Mitropolit G. Bănulescu-Bodoni',
    landmark: 'Arch side',
    role: 'Site support',
    taskDescription:
      'Support evening lighting setup, guide attendees along marked paths, and wrap up equipment.',
    image: '/images/valea-morilor.png',
    registered: 4,
    min: 6,
    max: 10,
    published: true,
    ageRestriction: '18+',
    withFriends: false,
    shiftsCovered: 1,
    totalShifts: 1,
    mapPin: { x: 55, y: 24, icon: 'nightlight', color: '#52665D' },
  },
  {
    id: 'botanical-draft',
    title: 'Botanical garden cleanup',
    dateShort: 'Sat, 26 Dec',
    timeRange: '09:00 – 13:00',
    duration: '4 h',
    city: 'Chișinău',
    meetingPoint: 'South gate · Str. Grădina Botanică',
    street: 'Str. Grădina Botanică',
    landmark: 'South gate',
    role: 'Site support',
    taskDescription:
      'Draft event — review final shift capacities and coordinator assignments before publishing.',
    image: '/images/food-drive.png',
    registered: 0,
    min: 6,
    max: 12,
    published: false,
    withFriends: false,
    shiftsCovered: 0,
    totalShifts: 1,
    mapPin: { x: 68, y: 74, icon: 'park', color: '#52665D' },
  },
];

export const INITIAL_SHIFTS: ShiftItem[] = [
  {
    id: 's1',
    eventId: 'valea-morilor',
    role: 'Logistics',
    date: 'Sat, 19 Dec',
    startDate: '19 Dec 2026',
    endDate: '19 Dec 2026',
    startTime: '08:00',
    endTime: '12:00',
    registered: 7,
    min: 10,
    max: 15,
    coordinator: 'Irina Popa',
    task: 'Hand out gloves and bags at the stairs.',
    allowSplit: true,
    volunteersList: ['Ana M.', 'Victor C.', 'Elena R.', 'Mihai L.', 'Artiom C.', 'Nina P.', 'Andrei S.'],
  },
  {
    id: 's2',
    eventId: 'valea-morilor',
    role: 'Registration',
    date: 'Sat, 19 Dec',
    startDate: '19 Dec 2026',
    endDate: '19 Dec 2026',
    startTime: '08:00',
    endTime: '12:00',
    registered: 8,
    min: 6,
    max: 10,
    coordinator: 'Dan Marcu',
    task: 'Check in volunteers and distribute safety vests.',
    allowSplit: true,
    volunteersList: ['Maria A.', 'Alina R.', 'Lia N.', 'Ana L.', 'Daniel D.', 'Alex V.', 'Maya P.', 'Dan G.'],
  },
  {
    id: 's3',
    eventId: 'valea-morilor',
    role: 'Logistics',
    date: 'Sat, 19 Dec',
    startDate: '19 Dec 2026',
    endDate: '19 Dec 2026',
    startTime: '12:00',
    endTime: '16:00',
    registered: 7,
    min: 6,
    max: 10,
    coordinator: 'Irina Popa',
    task: 'Collect sorted waste bags and coordinate transport.',
    allowSplit: false,
    volunteersList: ['Alina S.', 'Ion B.', 'Alex A.', 'Artem M.', 'Iulia A.', 'Livia L.', 'Maria C.'],
  },
  {
    id: 's4',
    eventId: 'valea-morilor',
    role: 'Info point',
    date: 'Sat, 19 Dec',
    startDate: '19 Dec 2026',
    endDate: '19 Dec 2026',
    startTime: '16:00',
    endTime: '20:00',
    registered: 6,
    min: 5,
    max: 6,
    coordinator: 'Ion Rusu',
    task: 'Answer visitor questions and close down the booth.',
    allowSplit: false,
    volunteersList: ['Emil L.', 'Diana B.', 'Paul A.', 'Max B.', 'Maria R.', 'Alex T.'],
  },
  {
    id: 's5',
    eventId: 'food-drive',
    role: 'Distribution',
    date: 'Sun, 20 Dec',
    startDate: '20 Dec 2026',
    endDate: '20 Dec 2026',
    startTime: '12:00',
    endTime: '16:00',
    registered: 9,
    min: 8,
    max: 12,
    coordinator: 'Dan Marcu',
    task: 'Pack family food boxes and welcome visitors.',
    allowSplit: true,
    volunteersList: ['Lia D.', 'Elena R.', 'Victor C.', 'Maria A.'],
  },
  {
    id: 's6',
    eventId: 'evening-park',
    role: 'Site support',
    date: 'Sun, 20 Dec',
    startDate: '20 Dec 2026',
    endDate: '20 Dec 2026',
    startTime: '16:00',
    endTime: '20:00',
    registered: 4,
    min: 6,
    max: 10,
    coordinator: 'Ion Rusu',
    task: 'Lighting setup and evening path guidance (18+).',
    allowSplit: false,
    volunteersList: ['Mihai L.', 'Dan L.', 'Daniel M.', 'Elena R.'],
  },
  {
    id: 's7',
    eventId: 'botanical-draft',
    role: 'Site support',
    date: 'Sat, 26 Dec',
    startDate: '26 Dec 2026',
    endDate: '26 Dec 2026',
    startTime: '09:00',
    endTime: '13:00',
    registered: 0,
    min: 6,
    max: 12,
    coordinator: 'Ion Rusu',
    task: 'Clear walking paths and sort garden debris.',
    allowSplit: true,
    volunteersList: [],
  },
];

export const INITIAL_VOLUNTEERS: VolunteerRecord[] = [
  {
    id: 'ana',
    name: 'Ana Moraru',
    shortName: 'Ana M.',
    email: 'ana@example.com',
    phone: '+373 •• ••• 123',
    age: 24,
    availability: 'Sat · 08:00 – 16:00',
    availabilitySlots: [{ id: 'av-ana', day: 'Sat', from: '08:00', until: '16:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Present',
    checkIn: '08:00',
    hoursWorked: '4 h 00 min',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'victor',
    name: 'Victor Cojocaru',
    shortName: 'Victor C.',
    email: 'victor@example.com',
    phone: '+373 •• ••• 412',
    age: 26,
    availability: 'Sat · 07:30 – 13:00',
    availabilitySlots: [{ id: 'av-victor', day: 'Sat', from: '07:30', until: '13:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Present',
    checkIn: '07:58',
    hoursWorked: '4 h 00 min',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'elena',
    name: 'Elena Rusu',
    shortName: 'Elena R.',
    email: 'elena@example.com',
    phone: '+373 •• ••• 829',
    age: 22,
    availability: 'Sat · 08:00 – 14:00',
    availabilitySlots: [{ id: 'av-elena', day: 'Sat', from: '08:00', until: '14:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Present',
    checkIn: '08:12',
    hoursWorked: '3 h 48 min',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'mihai',
    name: 'Mihai Lupu',
    shortName: 'Mihai L.',
    email: 'mihai@example.com',
    phone: '+373 •• ••• 210',
    age: 29,
    availability: 'Sat · 08:00 – 12:00',
    availabilitySlots: [{ id: 'av-mihai', day: 'Sat', from: '08:00', until: '12:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Present',
    checkIn: '07:59',
    hoursWorked: '4 h 00 min',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'artiom',
    name: 'Artiom Cuciuc',
    shortName: 'Artiom C.',
    email: 'volunteer@example.com',
    phone: '+373 69 554 210',
    age: 23,
    availability: 'Sat · 08:00 – 16:00, Sun · 12:00 – 20:00',
    availabilitySlots: [
      { id: 'av-artiom-1', day: 'Sat', from: '08:00', until: '16:00' },
      { id: 'av-artiom-2', day: 'Sun', from: '12:00', until: '20:00' },
    ],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Present',
    checkIn: '08:00',
    hoursWorked: '4 h 00 min',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'nina',
    name: 'Nina Popescu',
    shortName: 'Nina P.',
    email: 'nina@example.com',
    phone: '+373 •• ••• 719',
    age: 21,
    availability: 'Sat · 08:00 – 12:00',
    availabilitySlots: [{ id: 'av-nina', day: 'Sat', from: '08:00', until: '12:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Expected',
    hoursWorked: '0 h',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'andrei',
    name: 'Andrei Sandu',
    shortName: 'Andrei S.',
    email: 'andrei@example.com',
    phone: '+373 •• ••• 903',
    age: 25,
    availability: 'Sat · 08:00 – 12:00',
    availabilitySlots: [{ id: 'av-andrei', day: 'Sat', from: '08:00', until: '12:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Expected',
    hoursWorked: '0 h',
    assignedShift: 'Sat, 19 Dec  ·  08:00 – 12:00',
  },
  {
    id: 'sofia',
    name: 'Sofia Rusu',
    shortName: 'Sofia R.',
    email: 'sofia@example.com',
    phone: '+373 •• ••• 318',
    age: 22,
    availability: 'Sat · 08:00 – 16:00',
    availabilitySlots: [{ id: 'av-sofia', day: 'Sat', from: '08:00', until: '16:00' }],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Available',
    hoursWorked: '0 h',
  },
  {
    id: 'luca',
    name: 'Luca Sandu',
    shortName: 'Luca S.',
    email: 'luca@example.com',
    phone: '+373 •• ••• 622',
    age: 17,
    availability: 'Sat · 08:00 – 12:00',
    availabilitySlots: [{ id: 'av-luca', day: 'Sat', from: '08:00', until: '12:00' }],
    preferredRole: 'Any role',
    role: 'Any role',
    status: 'Available',
    hoursWorked: '0 h',
  },
  {
    id: 'daniel',
    name: 'Daniel Munteanu',
    shortName: 'Daniel M.',
    email: 'daniel@example.com',
    phone: '+373 •• ••• 741',
    age: 27,
    availability: 'Not specified',
    availabilitySlots: [],
    preferredRole: 'Logistics',
    role: 'Logistics',
    status: 'Available',
    hoursWorked: '0 h',
  },
];

export const INITIAL_CANDIDATES = [
  { id: 'sofia', name: 'Sofia Rusu', shortName: 'Sofia R.', info: '08:00 – 16:00  ·  Logistics', freeUntil: 'Free until 16:00', tag: 'Best fit', status: 'Available' as const },
  { id: 'luca', name: 'Luca Sandu', shortName: 'Luca S.', info: '08:00 – 12:00  ·  Any role', freeUntil: 'Free until 12:00', tag: 'Available', status: 'Available' as const },
  { id: 'daniel', name: 'Daniel Munteanu', shortName: 'Daniel M.', info: 'Logistics  ·  Free until 14:00', freeUntil: 'Free until 14:00', tag: 'Available', status: 'Available' as const },
  { id: 'dan-l', name: 'Dan Lupu', shortName: 'Dan L.', info: 'Registration  ·  08:00 – 12:00', freeUntil: 'Busy until 12:00', tag: 'Overlap', status: 'Unavailable' as const },
  { id: 'ada', name: 'Ada Croitoru', shortName: 'Ada C.', info: 'Available from 12:00', freeUntil: 'From 12:00', tag: 'Outside shift', status: 'Unavailable' as const },
];

export const INITIAL_COORDINATORS: CoordinatorRecord[] = [
  { id: 'c-irina', name: 'Irina Popa', assignment: 'Logistics  ·  08:00 – 12:00', assigned: true },
  { id: 'c-dan', name: 'Dan Marcu', assignment: 'Registration  ·  08:00 – 12:00', assigned: true },
  { id: 'c-ion', name: 'Ion Rusu', assignment: 'Available all day', assigned: false },
];

export const INITIAL_ORG_ACCESS_REQUESTS: AccessRequest[] = [
  { id: 'ar1', name: 'Irina Popa', role: 'Coordinator', email: 'irina@example.com', organization: 'Relay Chișinău', status: 'Pending' },
  { id: 'ar2', name: 'Matei Sandu', role: 'Organizer', email: 'matei@example.com', organization: 'Relay Chișinău', status: 'Pending' },
];

export const INITIAL_ADMIN_REQUESTS: OrganizerAdminRequest[] = [
  {
    id: 'green-moldova',
    orgName: 'Green Moldova NGO',
    contactName: 'Elena Rusu',
    city: 'Chișinău',
    submittedLabel: 'Submitted 2h ago',
    summary: 'Elena Rusu · Chișinău · Submitted 2h ago · 150 expected volunteers',
    regId: 'MD-2026-8841',
    domain: 'greenmoldova.org',
    orgType: 'Non-profit',
    email: 'elena@greenmoldova.org',
    phone: '+373 69 000 111',
    plannedActivity: 'Monthly park cleanups & recycling drives (50–200 volunteers per event)',
    status: 'Pending',
  },
  {
    id: 'city-food-bank',
    orgName: 'City Food Bank',
    contactName: 'Andrei Popa',
    city: 'Bălți',
    submittedLabel: 'Submitted yesterday',
    summary: 'Andrei Popa · Bălți · Submitted yesterday · Weekly food drives',
    regId: 'MD-2026-7732',
    domain: 'cityfoodbank.md',
    orgType: 'Community charity',
    email: 'andrei@cityfoodbank.md',
    phone: '+373 68 412 200',
    plannedActivity: 'Weekly produce sorting and neighborhood meal parcel delivery.',
    status: 'Pending',
  },
  {
    id: 'youth-eco-hub',
    orgName: 'Youth Eco Hub',
    contactName: 'Maria Lungu',
    city: 'Chișinău',
    submittedLabel: 'Approved on 18 Dec',
    summary: 'Maria Lungu · Approved on 18 Dec · Active organizer account',
    regId: 'MD-2026-6019',
    domain: 'youthecohub.org',
    orgType: 'Youth NGO',
    email: 'maria@youthecohub.org',
    phone: '+373 60 882 914',
    plannedActivity: 'School recycling workshops and weekend river cleanups.',
    status: 'Approved',
  },
];

// Canonical shared threads:
// - 'artiom' is shared 1:1 between Volunteer (Artiom C.) and Coordinator (Irina P.)
// - 'lia' is Volunteer <-> Shift partner (Lia D.)
// - 'nina' is Coordinator <-> Volunteer (Nina P.)
export const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {
  artiom: [
    {
      id: 'm1',
      senderRole: 'volunteer',
      senderName: 'Artiom C.',
      text: 'I can’t find the meeting point.',
      time: '07:51',
    },
    {
      id: 'm2',
      senderRole: 'coordinator',
      senderName: 'Irina P.',
      text: 'Take the path down to the lake.\nWe’re by the main stairs.',
      time: '07:52',
    },
    {
      id: 'm3',
      senderRole: 'volunteer',
      senderName: 'Artiom C.',
      text: 'Found you. Thanks!',
      time: '07:54',
    },
  ],
  lia: [
    {
      id: 'm4',
      senderRole: 'partner',
      senderName: 'Lia D.',
      text: 'Hey! Are you taking the 08:00 shift?',
      time: '07:40',
    },
    {
      id: 'm5',
      senderRole: 'volunteer',
      senderName: 'Artiom C.',
      text: 'Yes, I can handover at 10:00 if you want.',
      time: '07:42',
    },
    {
      id: 'm6',
      senderRole: 'partner',
      senderName: 'Lia D.',
      text: 'See you at 10!',
      time: '07:45',
    },
  ],
  nina: [
    {
      id: 'm7',
      senderRole: 'volunteer',
      senderName: 'Nina P.',
      text: 'Hi Irina! My bus got delayed by 10 minutes.',
      time: '08:02',
    },
    {
      id: 'm8',
      senderRole: 'volunteer',
      senderName: 'Nina P.',
      text: 'I’m almost at Valea Morilor, running a bit late.',
      time: '08:04',
    },
  ],
};

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n-vol-1',
    audience: 'volunteer',
    title: 'Confirm your shift',
    body: 'Valea Morilor  ·  Tomorrow at 08:00',
    time: '07:30',
    read: false,
    icon: 'event_available',
    to: '/volunteer/my-events',
  },
  {
    id: 'n-vol-2',
    audience: 'volunteer',
    title: 'Swap request from Lia D.',
    body: 'Wants to trade Community food drive (Sun 12:00)',
    time: '07:46',
    read: false,
    icon: 'swap_horiz',
    to: '/volunteer/swap-shift',
  },
  {
    id: 'n-vol-3',
    audience: 'volunteer',
    title: 'A spot opened up',
    body: 'Community food drive  ·  Sunday',
    time: 'Yesterday',
    read: true,
    icon: 'schedule',
    to: '/volunteer/event/food-drive',
  },
  {
    id: 'n-coord-1',
    audience: 'coordinator',
    title: 'Nina P. running late',
    body: 'Message · Almost at Valea Morilor',
    time: '08:04',
    read: false,
    icon: 'chat_bubble',
    to: '/coordinator/chat/nina',
  },
  {
    id: 'n-coord-2',
    audience: 'coordinator',
    title: 'Ana M. checked in',
    body: '08:00 · Main stairs',
    time: '08:00',
    read: true,
    icon: 'check_circle',
    to: '/coordinator/team',
  },
  {
    id: 'n-coord-3',
    audience: 'coordinator',
    title: 'Next team reminder',
    body: 'Handover at 11:45',
    time: '07:45',
    read: false,
    icon: 'schedule',
    to: '/coordinator/handover',
  },
];

export const INITIAL_SWAP_REQUESTS: ShiftSwapRequest[] = [
  {
    id: 'sw-1',
    fromVolunteerId: 'lia',
    fromVolunteerName: 'Lia D.',
    fromEventId: 'food-drive',
    fromShiftId: 's5',
    targetVolunteerName: 'Artiom C.',
    targetEventId: 'valea-morilor',
    mode: 'direct',
    status: 'Pending',
    createdAt: '07:46',
    incoming: true,
  },
];

export const INITIAL_FRIENDS: FriendItem[] = [
  { id: 'f-vlad', name: 'Vlad P.', event: 'Wants to connect', status: 'pending' },
  { id: 'f-lia', name: 'Lia D.', event: 'Community food drive', status: 'friend' },
  { id: 'f-elena', name: 'Elena R.', event: 'Evening park crew', status: 'friend' },
];

export const INITIAL_CERTIFICATES: CertificateItem[] = [
  { id: 'cert-1', title: '10 volunteer hours', subtitle: '12 h 30 min logged', earned: true, progressPct: 100 },
  { id: 'cert-2', title: '3 completed events', subtitle: '3 events attended', earned: true, progressPct: 100 },
  { id: 'cert-3', title: '25 volunteer hours', subtitle: '12 h 30 min to go', earned: false, progressPct: 50 },
];

export const INCOMING_TEAM_INITIAL = [
  { name: 'Alex A.', status: 'Present' as const },
  { name: 'Alina S.', status: 'Present' as const },
  { name: 'Ion B.', status: 'Present' as const },
  { name: 'Artem M.', status: 'Present' as const },
  { name: 'Iulia A.', status: 'Present' as const },
  { name: 'Livia L.', status: 'Present' as const },
  { name: 'Maria C.', status: 'Expected' as const },
];

export const AVAILABILITY_REVIEWS = [
  { id: 'rev1', name: 'Sofia Rusu', raw: 'după ora 14', note: 'Day not specified', defaultDay: 'Sat', defaultFrom: '14:00', defaultUntil: '20:00' },
  { id: 'rev2', name: 'Luca Sandu', raw: 'dimineață sâmbătă', note: 'Confirm end time', defaultDay: 'Sat', defaultFrom: '08:00', defaultUntil: '12:00' },
  { id: 'rev3', name: 'Daniel Munteanu', raw: 'după-amiază', note: 'Day not specified', defaultDay: 'Sun', defaultFrom: '13:00', defaultUntil: '17:00' },
  { id: 'rev4', name: 'Maria Lungu', raw: 'toată ziua duminică', note: 'Verify break window', defaultDay: 'Sun', defaultFrom: '09:00', defaultUntil: '18:00' },
];
