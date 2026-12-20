import {
  AppNotification,
  AvailabilitySlot,
  CertificateItem,
  ChatMessage,
  EventItem,
  OrganizerAdminRequest,
  ShiftItem,
} from '../data/mockData';
import { Language } from './translations';

const STATUS_MAP: Record<string, Record<Language, string>> = {
  Present: { en: 'Present', ru: 'На месте', ro: 'Prezent' },
  Expected: { en: 'Expected', ru: 'Ожидается', ro: 'Așteptat' },
  'Checked out': { en: 'Checked out', ru: 'Завершил', ro: 'Ieșit' },
  Pending: { en: 'Pending', ru: 'Ожидает', ro: 'În așteptare' },
  Approved: { en: 'Approved', ru: 'Одобрено', ro: 'Aprobat' },
  Declined: { en: 'Declined', ru: 'Отклонено', ro: 'Refuzat' },
  Rejected: { en: 'Rejected', ru: 'Отклонено', ro: 'Respins' },
  Accepted: { en: 'Accepted', ru: 'Принято', ro: 'Acceptat' },
  Cancelled: { en: 'Cancelled', ru: 'Отменено', ro: 'Anulat' },
  Assigned: { en: 'Assigned', ru: 'Назначен', ro: 'Alocat' },
  Available: { en: 'Available', ru: 'Свободен', ro: 'Disponibil' },
  Unavailable: { en: 'Unavailable', ru: 'Недоступен', ro: 'Indisponibil' },
  'Best fit': { en: 'Best fit', ru: 'Идеально', ro: 'Potrivit' },
  Overlap: { en: 'Overlap', ru: 'Пересечение', ro: 'Suprapunere' },
  'Outside shift': { en: 'Outside shift', ru: 'Вне смены', ro: 'În afara turei' },
  Live: { en: 'Live', ru: 'Идёт', ro: 'Activ' },
  Next: { en: 'Next', ru: 'Далее', ro: 'Urmează' },
  Draft: { en: 'Draft', ru: 'Черновик', ro: 'Ciornă' },
  Published: { en: 'Published', ru: 'Опубликовано', ro: 'Publicat' },
};

const DAY_MAP: Record<string, Record<Language, string>> = {
  Mon: { en: 'Mon', ru: 'Пн', ro: 'Lun' },
  Tue: { en: 'Tue', ru: 'Вт', ro: 'Mar' },
  Wed: { en: 'Wed', ru: 'Ср', ro: 'Mie' },
  Thu: { en: 'Thu', ru: 'Чт', ro: 'Joi' },
  Fri: { en: 'Fri', ru: 'Пт', ro: 'Vin' },
  Sat: { en: 'Sat', ru: 'Сб', ro: 'Sâm' },
  Sun: { en: 'Sun', ru: 'Вс', ro: 'Dum' },
  Any: { en: 'Any', ru: 'Любой', ro: 'Oricând' },
  Saturday: { en: 'Saturday', ru: 'Суббота', ro: 'Sâmbătă' },
  Sunday: { en: 'Sunday', ru: 'Воскресенье', ro: 'Duminică' },
};

const SHIFT_ROLE_MAP: Record<string, Record<Language, string>> = {
  Logistics: { en: 'Logistics', ru: 'Логистика', ro: 'Logistică' },
  Registration: { en: 'Registration', ru: 'Регистрация', ro: 'Înregistrare' },
  Distribution: { en: 'Distribution', ru: 'Раздача', ro: 'Distribuție' },
  'Info point': { en: 'Info point', ru: 'Инфопункт', ro: 'Punct info' },
  'Site support': { en: 'Site support', ru: 'Поддержка площадки', ro: 'Suport teren' },
  Support: { en: 'Support', ru: 'Поддержка', ro: 'Suport' },
  'Any role': { en: 'Any role', ru: 'Любая роль', ro: 'Orice rol' },
  Coordinator: { en: 'Coordinator', ru: 'Координатор', ro: 'Coordonator' },
  Organizer: { en: 'Organizer', ru: 'Организатор', ro: 'Organizator' },
  'Lead organizer': { en: 'Lead organizer', ru: 'Главный организатор', ro: 'Organizator principal' },
  Administrator: { en: 'Administrator', ru: 'Администратор', ro: 'Administrator' },
};

const USER_ROLE_MAP: Record<string, Record<Language, string>> = {
  volunteer: { en: 'Volunteer', ru: 'Волонтёр', ro: 'Voluntar' },
  organizer: { en: 'Organizer', ru: 'Организатор', ro: 'Organizator' },
  coordinator: { en: 'Coordinator', ru: 'Координатор', ro: 'Coordonator' },
  admin: { en: 'Platform Admin', ru: 'Админ платформы', ro: 'Admin platformă' },
};

const PREF_KEY_MAP: Record<string, Record<Language, string>> = {
  // Organizer
  'Access requests': { en: 'Access requests', ru: 'Запросы доступа', ro: 'Cereri de acces' },
  'Understaffed shifts': { en: 'Understaffed shifts', ru: 'Недобор на сменах', ro: 'Ture cu deficit' },
  'Replacement updates': { en: 'Replacement updates', ru: 'Обновления замен', ro: 'Actualizări înlocuiri' },
  'Schedule changes': { en: 'Schedule changes', ru: 'Изменения графика', ro: 'Modificări program' },
  // Coordinator
  'Shift reminders': { en: 'Shift reminders', ru: 'Напоминания о сменах', ro: 'Reamintiri ture' },
  'New assignments': { en: 'New assignments', ru: 'Новые назначения', ro: 'Alocări noi' },
  'Handover reminders': { en: 'Handover reminders', ru: 'Напоминания о передаче', ro: 'Reamintiri predare' },
  // Volunteer
  'Open spots nearby': { en: 'Open spots nearby', ru: 'Свободные места рядом', ro: 'Locuri libere aproape' },
  'Messages & chat': { en: 'Messages & chat', ru: 'Сообщения и чат', ro: 'Mesaje și chat' },
  'Friend invites': { en: 'Friend invites', ru: 'Приглашения друзей', ro: 'Invitații prieteni' },
};

const EVENT_LOCALE: Record<
  string,
  Record<
    Exclude<Language, 'en'>,
    Partial<Pick<EventItem, 'title' | 'dateShort' | 'duration' | 'city' | 'meetingPoint' | 'landmark' | 'role' | 'taskDescription'>>
  >
> = {
  'valea-morilor': {
    ru: {
      title: 'Уборка Valea Morilor',
      dateShort: 'Сб, 19 дек',
      duration: '4 ч',
      city: 'Кишинёв',
      meetingPoint: 'Главная лестница · ул. Алексея Матеевича, Кишинёв',
      landmark: 'Главная лестница',
      role: 'Логистика',
      taskDescription: 'Раздавайте перчатки и мешки у лестницы. Относите заполненные мешки к точке сбора у озера.',
    },
    ro: {
      title: 'Curățenie Valea Morilor',
      dateShort: 'Sâm, 19 dec',
      duration: '4 h',
      city: 'Chișinău',
      meetingPoint: 'Scările principale · Str. Alexei Mateevici, Chișinău',
      landmark: 'Scările principale',
      role: 'Logistică',
      taskDescription: 'Distribuiți mănuși și saci la scări. Aduceți sacii plini la punctul de colectare de lângă lac.',
    },
  },
  'food-drive': {
    ru: {
      title: 'Городской сбор продуктов',
      dateShort: 'Вс, 20 дек',
      duration: '4 ч',
      city: 'Кишинёв',
      meetingPoint: 'Центральный вход · бул. Штефан чел Маре',
      landmark: 'Центральный вход',
      role: 'Раздача',
      taskDescription: 'Сортируйте ящики со свежими продуктами, собирайте семейные наборы и помогайте на выдаче.',
    },
    ro: {
      title: 'Colectare comunitară de alimente',
      dateShort: 'Dum, 20 dec',
      duration: '4 h',
      city: 'Chișinău',
      meetingPoint: 'Intrarea centrală · Bd. Ștefan cel Mare',
      landmark: 'Intrarea centrală',
      role: 'Distribuție',
      taskDescription: 'Sortați lăzile cu produse proaspete, pregătiți pachete pentru familii și ajutați la punctul de ridicare.',
    },
  },
  'evening-park': {
    ru: {
      title: 'Вечерняя смена в парке',
      dateShort: 'Вс, 20 дек',
      duration: '4 ч',
      city: 'Кишинёв',
      meetingPoint: 'Соборный парк · у арки',
      landmark: 'У арки',
      role: 'Поддержка площадки',
      taskDescription: 'Помогайте с вечерним освещением, направляйте посетителей по маршрутам и собирайте оборудование.',
    },
    ro: {
      title: 'Echipa de seară în parc',
      dateShort: 'Dum, 20 dec',
      duration: '4 h',
      city: 'Chișinău',
      meetingPoint: 'Parcul Catedralei · lângă Arc',
      landmark: 'Lângă Arc',
      role: 'Suport teren',
      taskDescription: 'Ajutați la instalarea iluminatului de seară, ghidați participanții și strângeți echipamentul.',
    },
  },
  'botanical-draft': {
    ru: {
      title: 'Уборка Ботанического сада',
      dateShort: 'Сб, 26 дек',
      duration: '4 ч',
      city: 'Кишинёв',
      meetingPoint: 'Южные ворота · ул. Грэдина Ботаникэ',
      landmark: 'Южные ворота',
      role: 'Поддержка площадки',
      taskDescription: 'Черновик события — проверьте вместимость смен и назначьте координаторов перед публикацией.',
    },
    ro: {
      title: 'Curățenie Grădina Botanică',
      dateShort: 'Sâm, 26 dec',
      duration: '4 h',
      city: 'Chișinău',
      meetingPoint: 'Poarta de sud · Str. Grădina Botanică',
      landmark: 'Poarta de sud',
      role: 'Suport teren',
      taskDescription: 'Ciornă eveniment — verificați capacitatea turelor și coordonatorii înainte de publicare.',
    },
  },
};

const SHIFT_LOCALE: Record<
  string,
  Record<Exclude<Language, 'en'>, Partial<Pick<ShiftItem, 'role' | 'date' | 'task'>>>
> = {
  s1: {
    ru: { role: 'Логистика', date: 'Сб, 19 дек', task: 'Раздача перчаток и мешков у лестницы.' },
    ro: { role: 'Logistică', date: 'Sâm, 19 dec', task: 'Distribuție mănuși și saci la scări.' },
  },
  s2: {
    ru: { role: 'Регистрация', date: 'Сб, 19 дек', task: 'Отметка волонтёров и выдача жилетов.' },
    ro: { role: 'Înregistrare', date: 'Sâm, 19 dec', task: 'Înregistrarea voluntarilor și distribuirea vestelor.' },
  },
  s3: {
    ru: { role: 'Логистика', date: 'Сб, 19 дек', task: 'Сбор рассортированных мешков и координация транспорта.' },
    ro: { role: 'Logistică', date: 'Sâm, 19 dec', task: 'Colectarea sacilor sortați și coordonarea transportului.' },
  },
  s4: {
    ru: { role: 'Инфопункт', date: 'Сб, 19 дек', task: 'Ответы на вопросы гостей и закрытие стойки.' },
    ro: { role: 'Punct info', date: 'Sâm, 19 dec', task: 'Răspunsuri la întrebările vizitatorilor și închiderea standului.' },
  },
  s5: {
    ru: { role: 'Раздача', date: 'Вс, 20 дек', task: 'Сборка семейных наборов и встреча гостей.' },
    ro: { role: 'Distribuție', date: 'Dum, 20 dec', task: 'Pregătirea pachetelor alimentare și primirea vizitatorilor.' },
  },
  s6: {
    ru: { role: 'Поддержка площадки', date: 'Вс, 20 дек', task: 'Освещение и навигация по вечерним дорожкам (18+).' },
    ro: { role: 'Suport teren', date: 'Dum, 20 dec', task: 'Iluminat și ghidare pe aleile de seară (18+).' },
  },
  s7: {
    ru: { role: 'Поддержка площадки', date: 'Сб, 26 дек', task: 'Расчистка дорожек и сортировка садового мусора.' },
    ro: { role: 'Suport teren', date: 'Sâm, 26 dec', task: 'Curățarea aleilor și sortarea deșeurilor vegetale.' },
  },
};

const CERT_LOCALE: Record<string, Record<Exclude<Language, 'en'>, { title: string; subtitle: string }>> = {
  'cert-1': {
    ru: { title: '10 часов волонтёрства', subtitle: 'Зачтено 12 ч 30 мин' },
    ro: { title: '10 ore de voluntariat', subtitle: '12 h 30 min înregistrate' },
  },
  'cert-2': {
    ru: { title: '3 завершённых события', subtitle: 'Посещено 3 события' },
    ro: { title: '3 evenimente finalizate', subtitle: '3 evenimente participare' },
  },
  'cert-3': {
    ru: { title: '25 часов волонтёрства', subtitle: 'Осталось 12 ч 30 мин' },
    ro: { title: '25 ore de voluntariat', subtitle: 'Mai sunt 12 h 30 min' },
  },
};

const ADMIN_REQ_LOCALE: Record<
  string,
  Record<Exclude<Language, 'en'>, { summary: string; orgType: string; plannedActivity: string }>
> = {
  'green-moldova': {
    ru: {
      summary: 'Elena Rusu · Кишинёв · 2 ч назад · ~150 волонтёров',
      orgType: 'НКО',
      plannedActivity: 'Ежемесячные уборки парков и сбор вторсырья (50–200 волонтёров на событие)',
    },
    ro: {
      summary: 'Elena Rusu · Chișinău · acum 2h · ~150 voluntari',
      orgType: 'ONG non-profit',
      plannedActivity: 'Curățenii lunare în parcuri și colectare reciclabilă (50–200 voluntari)',
    },
  },
  'city-food-bank': {
    ru: {
      summary: 'Andrei Popa · Бельцы · Вчера · Еженедельные сборы еды',
      orgType: 'Благотворительный фонд',
      plannedActivity: 'Еженедельная сортировка продуктов и доставка наборов по районам.',
    },
    ro: {
      summary: 'Andrei Popa · Bălți · Ieri · Colecte săptămânale',
      orgType: 'Organizație caritabilă',
      plannedActivity: 'Sortare săptămânală de produse și livrarea pachetelor alimentare.',
    },
  },
  'youth-eco-hub': {
    ru: {
      summary: 'Maria Lungu · Одобрено 18 дек · Активный аккаунт',
      orgType: 'Молодёжное НКО',
      plannedActivity: 'Школьные воркшопы по переработке и уборки у рек по выходным.',
    },
    ro: {
      summary: 'Maria Lungu · Aprobat pe 18 dec · Cont activ',
      orgType: 'ONG de tineret',
      plannedActivity: 'Ateliere școlare de reciclare și curățenii de weekend pe malul râului.',
    },
  },
};

const NOTIF_LOCALE: Record<
  string,
  Record<Exclude<Language, 'en'>, { title: string; body: string; time: string }>
> = {
  'n-vol-1': {
    ru: { title: 'Подтвердите смену', body: 'Valea Morilor  ·  Завтра в 08:00', time: '07:30' },
    ro: { title: 'Confirmă tura ta', body: 'Valea Morilor  ·  Mâine la 08:00', time: '07:30' },
  },
  'n-vol-2': {
    ru: { title: 'Обмен от Lia D.', body: 'Предлагает «Городской сбор продуктов» (Вс 12:00)', time: '07:46' },
    ro: { title: 'Cerere schimb de la Lia D.', body: 'Vrea schimb pentru Colectare alimente (Dum 12:00)', time: '07:46' },
  },
  'n-vol-3': {
    ru: { title: 'Освободилось место', body: 'Городской сбор продуктов  ·  Воскресенье', time: 'Вчера' },
    ro: { title: 'S-a eliberat un loc', body: 'Colectare alimente  ·  Duminică', time: 'Ieri' },
  },
  'n-coord-1': {
    ru: { title: 'Nina P. опаздывает', body: 'Сообщение · Почти у Valea Morilor', time: '08:04' },
    ro: { title: 'Nina P. întârzie', body: 'Mesaj · Aproape de Valea Morilor', time: '08:04' },
  },
  'n-coord-2': {
    ru: { title: 'Ana M. отметилась', body: '08:00 · Главная лестница', time: '08:00' },
    ro: { title: 'Ana M. a făcut check-in', body: '08:00 · Scările principale', time: '08:00' },
  },
  'n-coord-3': {
    ru: { title: 'Напоминание о смене', body: 'Передача смены в 11:45', time: '07:45' },
    ro: { title: 'Reamintire echipa următoare', body: 'Predare tură la 11:45', time: '07:45' },
  },
};

const SEED_MSG_LOCALE: Record<string, Record<Exclude<Language, 'en'>, string>> = {
  m1: {
    ru: 'Не могу найти место встречи.',
    ro: 'Nu găsesc punctul de întâlnire.',
  },
  m2: {
    ru: 'Спускайся по дорожке к озеру.\nМы у главной лестницы.',
    ro: 'Coboară pe alee spre lac.\nSuntem la scările principale.',
  },
  m3: {
    ru: 'Нашёл вас. Спасибо!',
    ro: 'V-am găsit. Mulțumesc!',
  },
  m4: {
    ru: 'Привет! Ты берёшь смену в 08:00?',
    ro: 'Salut! Iei tura de la 08:00?',
  },
  m5: {
    ru: 'Да, могу передать в 10:00, если хочешь.',
    ro: 'Da, pot face predarea la 10:00 dacă vrei.',
  },
  m6: {
    ru: 'До встречи в 10!',
    ro: 'Ne vedem la 10!',
  },
  m7: {
    ru: 'Привет, Ирина! Автобус задержался на 10 минут.',
    ro: 'Salut, Irina! Autobuzul a întârziat 10 minute.',
  },
  m8: {
    ru: 'Я уже почти у Valea Morilor, немного опаздываю.',
    ro: 'Sunt aproape de Valea Morilor, întârzii puțin.',
  },
};

const AVAIL_REVIEW_NOTE: Record<string, Record<Exclude<Language, 'en'>, string>> = {
  'Day not specified': { ru: 'Не указан день', ro: 'Zi nespecificată' },
  'Confirm end time': { ru: 'Уточните время конца', ro: 'Confirmă ora de final' },
  'Verify break window': { ru: 'Проверьте перерыв', ro: 'Verifică pauza' },
};

const CANDIDATE_LOCALE: Record<
  string,
  Record<Exclude<Language, 'en'>, { info: string; freeUntil: string }>
> = {
  sofia: {
    ru: { info: '08:00 – 16:00  ·  Логистика', freeUntil: 'Свободна до 16:00' },
    ro: { info: '08:00 – 16:00  ·  Logistică', freeUntil: 'Liberă până la 16:00' },
  },
  luca: {
    ru: { info: '08:00 – 12:00  ·  Любая роль', freeUntil: 'Свободен до 12:00' },
    ro: { info: '08:00 – 12:00  ·  Orice rol', freeUntil: 'Liber până la 12:00' },
  },
  daniel: {
    ru: { info: 'Логистика  ·  Свободен до 14:00', freeUntil: 'Свободен до 14:00' },
    ro: { info: 'Logistică  ·  Liber până la 14:00', freeUntil: 'Liber până la 14:00' },
  },
  'dan-l': {
    ru: { info: 'Регистрация  ·  08:00 – 12:00', freeUntil: 'Занят до 12:00' },
    ro: { info: 'Înregistrare  ·  08:00 – 12:00', freeUntil: 'Ocupat până la 12:00' },
  },
  ada: {
    ru: { info: 'Свободна с 12:00', freeUntil: 'С 12:00' },
    ro: { info: 'Disponibilă de la 12:00', freeUntil: 'De la 12:00' },
  },
};

export function translateStatus(status: string, lang: Language): string {
  return STATUS_MAP[status]?.[lang] ?? status;
}

export function translateDay(day: string, lang: Language): string {
  return DAY_MAP[day]?.[lang] ?? day;
}

export function translateShiftRole(role: string, lang: Language): string {
  return SHIFT_ROLE_MAP[role]?.[lang] ?? role;
}

export function translateUserRole(role: string, lang: Language): string {
  return USER_ROLE_MAP[role]?.[lang] ?? role;
}

export function translatePrefKey(key: string, lang: Language): string {
  return PREF_KEY_MAP[key]?.[lang] ?? key;
}

export function formatAvailabilityLocalized(
  slots: AvailabilitySlot[] | undefined,
  lang: Language
): string {
  if (!slots || slots.length === 0) {
    return lang === 'ru' ? 'Не указана' : lang === 'ro' ? 'Nesetată' : 'Not set';
  }
  return slots
    .map((s) => `${translateDay(s.day, lang)} · ${s.from}–${s.until}`)
    .join(', ');
}

export function localizeEvent(ev: EventItem, lang: Language): EventItem {
  if (lang === 'en') return ev;
  const patch = EVENT_LOCALE[ev.id]?.[lang];
  if (patch) return { ...ev, ...patch };
  return { ...ev, role: translateShiftRole(ev.role, lang) };
}

export function localizeShift(s: ShiftItem, lang: Language): ShiftItem {
  if (lang === 'en') return s;
  const patch = SHIFT_LOCALE[s.id]?.[lang];
  if (patch) return { ...s, ...patch };
  return { ...s, role: translateShiftRole(s.role, lang) };
}

export function localizeCertificate(c: CertificateItem, lang: Language): CertificateItem {
  if (lang === 'en') return c;
  const patch = CERT_LOCALE[c.id]?.[lang];
  return patch ? { ...c, ...patch } : c;
}

export function localizeAdminRequest(
  r: OrganizerAdminRequest,
  lang: Language
): OrganizerAdminRequest {
  if (lang === 'en') return r;
  const patch = ADMIN_REQ_LOCALE[r.id]?.[lang];
  return patch ? { ...r, ...patch } : r;
}

export function localizeNotification(n: AppNotification, lang: Language): AppNotification {
  if (lang === 'en') return n;
  const patch = NOTIF_LOCALE[n.id]?.[lang];
  if (patch) return { ...n, ...patch };
  // Also localize previously persisted runtime "Message from <Name>" titles across languages
  const msgMatch = n.title.match(/^(?:Message from|Сообщение от|Mesaj de la)\s+(.+)$/);
  if (msgMatch) {
    const sender = msgMatch[1];
    return {
      ...n,
      title:
        lang === 'ru'
          ? `Сообщение от ${sender}`
          : `Mesaj de la ${sender}`,
    };
  }
  return n;
}

export function localizeAvailabilityReview<
  T extends { id: string; note: string; defaultDay: string }
>(r: T, lang: Language): T {
  if (lang === 'en') return r;
  return {
    ...r,
    note: AVAIL_REVIEW_NOTE[r.note]?.[lang] ?? r.note,
  };
}

export function localizeCandidate<
  T extends { id: string; info: string; freeUntil: string; tag: string }
>(c: T, lang: Language): T {
  if (lang === 'en') return c;
  const patch = CANDIDATE_LOCALE[c.id]?.[lang];
  return {
    ...c,
    info: patch?.info ?? c.info,
    freeUntil: patch?.freeUntil ?? c.freeUntil,
    tag: translateStatus(c.tag, lang),
  };
}

export function localizeCoordinatorAssignment(assignment: string, lang: Language): string {
  if (lang === 'en') return assignment;
  if (assignment === 'Available all day') {
    return lang === 'ru' ? 'Свободен весь день' : 'Disponibil toată ziua';
  }
  return assignment
    .replace('Logistics', translateShiftRole('Logistics', lang))
    .replace('Registration', translateShiftRole('Registration', lang))
    .replace('Distribution', translateShiftRole('Distribution', lang))
    .replace('Info point', translateShiftRole('Info point', lang))
    .replace('Site support', translateShiftRole('Site support', lang));
}

export function localizeFriendEvent(text: string, lang: Language): string {
  if (lang === 'en') return text;
  const map: Record<string, Record<Exclude<Language, 'en'>, string>> = {
    'Wants to connect': { ru: 'Хочет добавиться в друзья', ro: 'Vrea să se conecteze' },
    'Community food drive': { ru: 'Городской сбор продуктов', ro: 'Colectare comunitară de alimente' },
    'Evening park crew': { ru: 'Вечерняя смена в парке', ro: 'Echipa de seară în parc' },
    'Valea Morilor cleanup': { ru: 'Уборка Valea Morilor', ro: 'Curățenie Valea Morilor' },
    'Invited you to join': { ru: 'Пригласил(а) присоединиться', ro: 'Te-a invitat să participi' },
    'Invite sent': { ru: 'Приглашение отправлено', ro: 'Invitație trimisă' },
  };
  return map[text]?.[lang] ?? text;
}

export function localizeSeedMessage(msg: ChatMessage, lang: Language): string {
  if (lang === 'en') return msg.text;
  return SEED_MSG_LOCALE[msg.id]?.[lang] ?? msg.text;
}
