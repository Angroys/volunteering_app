import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { readAndCompressImage } from '../../utils/notifications';

const PRESET_PHOTOS = [
  { label: 'Valea Morilor', url: '/images/valea-morilor.png' },
  { label: 'Food drive', url: '/images/food-drive.png' },
];

const calcDuration = (start: string, end: string): string => {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return '4 h';
  const diffMin = Math.max(30, eh * 60 + em - (sh * 60 + sm));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} m`;
};

export const EventFormPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    events,
    draftLocation,
    setDraftLocation,
    draftEventForm,
    setDraftEventForm,
    resetDraftEventForm,
    addEvent,
    updateEvent,
    setActiveEventId,
    showToast,
  } = useApp();
  const { t } = useI18n();

  const isEdit = Boolean(id);
  const existing = isEdit ? events.find((e) => e.id === id) : undefined;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isEdit && existing && draftEventForm.editingId !== existing.id) {
      const [startTime = '08:00', endTime = '12:00'] = existing.timeRange
        .split('–')
        .map((val) => val.trim());
      setDraftEventForm({
        editingId: existing.id,
        title: existing.title,
        desc: existing.taskDescription,
        starts: existing.dateShort,
        ends: existing.dateShort,
        startTime,
        endTime,
        ageReq: existing.ageRestriction === '18+' ? '18+' : 'All ages',
        photo: existing.image,
        published: existing.published,
      });
      setDraftLocation({
        street: existing.street,
        landmark: existing.landmark,
        x: existing.mapPin.x,
        y: existing.mapPin.y,
      });
    } else if (!isEdit && draftEventForm.editingId) {
      resetDraftEventForm();
    }
  }, [isEdit, existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 960);
      setDraftEventForm({ photo: dataUrl });
      showToast(t('toast.coverUploaded'));
    } catch {
      showToast(t('toast.coverReadError'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftEventForm.title.trim()) {
      showToast(t('toast.enterEventName'));
      return;
    }

    const timeRange = `${draftEventForm.startTime} – ${draftEventForm.endTime}`;
    const duration = calcDuration(draftEventForm.startTime, draftEventForm.endTime);

    if (isEdit && existing) {
      updateEvent({
        ...existing,
        title: draftEventForm.title.trim(),
        taskDescription: draftEventForm.desc.trim() || existing.taskDescription,
        dateShort: draftEventForm.starts.slice(0, 12),
        timeRange,
        duration,
        meetingPoint: `${draftLocation.landmark} · ${draftLocation.street}`,
        street: draftLocation.street,
        landmark: draftLocation.landmark,
        mapPin: { ...existing.mapPin, x: draftLocation.x, y: draftLocation.y },
        image: draftEventForm.photo,
        ageRestriction: draftEventForm.ageReq === '18+' ? '18+' : undefined,
        published: draftEventForm.published,
      });
      setActiveEventId(existing.id);
      resetDraftEventForm();
      showToast(t('toast.eventUpdated'));
      navigate(`/organizer/event/${existing.id}`);
      return;
    }

    const newId = addEvent({
      title: draftEventForm.title.trim(),
      dateShort: draftEventForm.starts.slice(0, 6),
      timeRange,
      duration,
      city: 'Chișinău',
      meetingPoint: `${draftLocation.landmark} · ${draftLocation.street}`,
      street: draftLocation.street,
      landmark: draftLocation.landmark,
      role: 'Logistics',
      taskDescription: draftEventForm.desc.trim() || 'Event shift duties.',
      image: draftEventForm.photo,
      registered: 0,
      min: 6,
      max: 12,
      ageRestriction: draftEventForm.ageReq === '18+' ? '18+' : undefined,
      withFriends: true,
      shiftsCovered: 0,
      totalShifts: 1,
      published: draftEventForm.published,
    });
    resetDraftEventForm();
    showToast(draftEventForm.published ? t('toast.eventCreatedPublished') : t('toast.eventSavedDraft'));
    navigate(`/organizer/event/${newId}`);
  };

  if (isEdit && !existing) {
    return (
      <PageTransition className="pb-10">
        <TopBar title={t('org.editEventTitle')} onBack={() => navigate('/organizer')} />
        <main className="px-5 md:mx-auto md:max-w-[600px]">
          <div className="rounded-[24px] border border-[#DDE8DF] bg-[#F3F8F0] p-6 text-center">
            <p className="font-display text-[26px] text-[#102D24]">{t('org.eventNotFound')}</p>
            <Button variant="primary" size="md" className="mt-4" onClick={() => navigate('/organizer')}>
              {t('org.backToEvents')}
            </Button>
          </div>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="pb-10">
      <TopBar
        title={isEdit ? t('org.editEventTitle') : t('org.createEventTitle')}
        onBack={() => navigate(isEdit && existing ? `/organizer/event/${existing.id}` : '/organizer')}
      />

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-4 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8"
      >
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-[#102D24]">
            {t('org.coverPhoto')}
          </span>
          <div className="relative h-[160px] w-full overflow-hidden rounded-[20px] border border-[#DDE8DF] bg-[#F3F8F0]">
            <img
              src={draftEventForm.photo}
              alt={t('org.coverPhoto')}
              className="h-full w-full object-cover"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <div className="absolute bottom-3 right-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-full bg-[#00543B] px-3.5 text-[12px] font-bold text-white shadow-sm cursor-pointer"
              >
                <Icon name="upload" size={16} />
                {uploading ? t('org.uploading') : t('org.uploadPhoto')}
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#52665D]">{t('org.presets')}</span>
            {PRESET_PHOTOS.map((p) => (
              <button
                key={p.url}
                type="button"
                onClick={() => setDraftEventForm({ photo: p.url })}
                className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer border transition-colors ${
                  draftEventForm.photo === p.url
                    ? 'border-[#00543B] bg-[#E3F5CE] text-[#00543B]'
                    : 'border-[#DDE8DF] bg-white text-[#52665D]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <Input
          label={t('org.eventName')}
          placeholder={t('org.eventNamePh')}
          value={draftEventForm.title}
          onChange={(e) => setDraftEventForm({ title: e.target.value })}
          required
        />
        <Input
          label={t('org.description')}
          placeholder={t('org.descriptionPh')}
          value={draftEventForm.desc}
          onChange={(e) => setDraftEventForm({ desc: e.target.value })}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t('org.starts')}
            value={draftEventForm.starts}
            onChange={(e) => setDraftEventForm({ starts: e.target.value })}
          />
          <Input
            label={t('org.ends')}
            value={draftEventForm.ends}
            onChange={(e) => setDraftEventForm({ ends: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t('org.startTime')}
            type="time"
            value={draftEventForm.startTime}
            onChange={(e) => setDraftEventForm({ startTime: e.target.value })}
          />
          <Input
            label={t('org.endTime')}
            type="time"
            value={draftEventForm.endTime}
            onChange={(e) => setDraftEventForm({ endTime: e.target.value })}
          />
        </div>

        <button
          type="button"
          onClick={() =>
            navigate(
              `/organizer/meeting-point?return=${encodeURIComponent(
                isEdit && existing ? `/organizer/event/${existing.id}/edit` : '/organizer/create-event'
              )}`
            )
          }
          className="flex flex-col gap-1 text-left cursor-pointer"
        >
          <span className="text-[13px] font-semibold text-[#102D24]">{t('common.location')}</span>
          <div className="flex h-[52px] items-center justify-between rounded-[16px] border border-[#CDDCCF] bg-white px-4">
            <div>
              <p className="text-[14px] font-semibold text-[#102D24]">{t('common.chisinau')}</p>
              <p className="text-[11px] font-medium text-[#52665D]">
                {draftLocation.landmark} · {draftLocation.street}
              </p>
            </div>
            <Icon name="chevron_right" size={20} className="text-[#52665D]" />
          </div>
        </button>

        <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-[#102D24]">{t('org.ageReq')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {draftEventForm.ageReq === '18+'
                ? t('org.ageReq18Desc')
                : t('org.ageReqAllDesc')}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            fullWidth={false}
            onClick={() =>
              setDraftEventForm({
                ageReq: draftEventForm.ageReq === 'All ages' ? '18+' : 'All ages',
              })
            }
          >
            {draftEventForm.ageReq === '18+' ? '18+' : t('org.allAges')}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[#DDE8DF] bg-[#E3F5CE]/55 px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-[#102D24]">{t('org.publishEvent')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">
              {draftEventForm.published
                ? t('org.publishOnDesc')
                : t('org.publishOffDesc')}
            </p>
          </div>
          <Toggle
            checked={draftEventForm.published}
            onChange={(val) => setDraftEventForm({ published: val })}
            label={t('org.publishEvent')}
          />
        </div>

        <Button type="submit" variant="primary" className="mt-3">
          {isEdit
            ? t('common.saveChanges')
            : draftEventForm.published
            ? t('org.createPublishBtn')
            : t('org.saveDraftBtn')}
        </Button>
      </form>
    </PageTransition>
  );
};

export const CreateEventPage = EventFormPage;

export const MeetingPointPage: React.FC = () => {
  const navigate = useNavigate();
  const { draftLocation, setDraftLocation, showToast } = useApp();
  const { t } = useI18n();
  const [street, setStreet] = useState(draftLocation.street);
  const [landmark, setLandmark] = useState(draftLocation.landmark);
  const [pin, setPin] = useState({ x: draftLocation.x, y: draftLocation.y });

  const returnTo =
    new URLSearchParams(window.location.search).get('return') || '/organizer/create-event';

  const handleSave = () => {
    setDraftLocation({ street, landmark, x: pin.x, y: pin.y });
    showToast(t('toast.meetingPointUpdated'));
    navigate(returnTo);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={t('org.meetingPointTitle')} onBack={() => navigate(returnTo)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[780px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {t('org.setLocation')}
        </h1>
        <p className="mt-1.5 text-[14px] font-medium text-[#52665D]">
          {t('org.chisinauMeeting')}
        </p>

        <div className="mt-4">
          <ChisinauMap
            height={190}
            showCityPill={false}
            showUserLocation={false}
            editablePin={pin}
            onMovePin={setPin}
          />
          <p className="mt-2 text-center text-[12px] font-semibold text-[#00543B]">
            {t('org.mapPinHint')}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <Input label={t('org.street')} value={street} onChange={(e) => setStreet(e.target.value)} />
          <Input label={t('org.landmark')} value={landmark} onChange={(e) => setLandmark(e.target.value)} />
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={handleSave}>
            {t('org.useThisLocation')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
