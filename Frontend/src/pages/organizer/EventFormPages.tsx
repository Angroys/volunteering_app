import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { api, imageUrl } from '../../lib/api';
import { readAndCompressImage } from '../../utils/notifications';
import { findAddress, hasGoogleMaps, streetAt, type LatLng } from '../../lib/maps';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

const MAX_PHOTOS = 8;

const sendPhoto = async (file: File) => {
  const form = new FormData();
  form.append('file', await fetch(await readAndCompressImage(file)).then((r) => r.blob()), 'photo.jpg');
  return (await api<{ path: string }>('/organizer/images', { form })).path;
};

/** Creates an event, or edits the one in the URL. */
export const EventFormPage: React.FC = () => {
  const navigate = useNavigate();
  // The draft survives the trip to the meeting point page.
  const { draft, setDraft, setActiveEvent, act, managed } = useApp();
  const { id: editId = '' } = useParams();
  const [busy, setBusy] = useState(false);

  // Start from the saved event, unless we're coming back from the map with changes.
  useEffect(() => {
    if (draft.id === editId) return;
    const ev = managed.find((e) => e.id === editId);
    setDraft(null);
    if (ev) {
      setDraft({
        id: ev.id, title: ev.title, desc: ev.description, starts: ev.startDate, ends: ev.endDate, photo: ev.photo, photos: ev.photos,
        adultsOnly: ev.minAge !== null, street: ev.street, landmark: ev.landmark, x: ev.mapPin.x, y: ev.mapPin.y, lat: ev.lat, lng: ev.lng,
      });
    }
  }, [draft.id, editId, managed, setDraft]);

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    await act(async () => setDraft({ photo: await sendPhoto(file) }));
    setBusy(false);
  };

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - draft.photos.length);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    await act(async () => {
      let photos = draft.photos;
      for (const file of files) {
        photos = [...photos, await sendPhoto(file)];
        setDraft({ photos }); // one that fails doesn't lose the ones before it
      }
    });
    setBusy(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    let id = editId;
    const ok = await act(async () => {
      const created = await api<{ id: string }>(`/organizer/events${editId && `/${editId}`}`, {
        method: editId ? 'PUT' : 'POST',
        body: {
          name: draft.title, description: draft.desc, starts_on: draft.starts, ends_on: draft.ends,
          street: draft.street || null, landmark: draft.landmark || null, image: draft.photo, photos: draft.photos,
          min_age: draft.adultsOnly ? 18 : null, map_x: draft.x, map_y: draft.y, lat: draft.lat, lng: draft.lng,
        },
      });
      id = created.id;
    }, editId ? tr('Event updated') : tr('Event created!'));
    setBusy(false);
    if (!ok) return;
    setDraft(null);
    setActiveEvent(id);
    navigate(`/organizer/event/${id}`);
  };
  const place = [draft.landmark, draft.street].filter(Boolean).join(' · ');

  return (
    <PageTransition className="pb-10">
      <TopBar title={editId ? tr('Edit event') : tr('Create event')} onBack={() => navigate(editId ? `/organizer/event/${editId}` : '/organizer')} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="relative h-[112px] w-full overflow-hidden rounded-[20px]">
          <img src={imageUrl(draft.photo)} alt={tr('Event cover')} className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() =>
              setDraft({
                photo: draft.photo.includes('valea-morilor') ? '/images/food-drive.png' : '/images/valea-morilor.png',
              })
            }
            className="absolute bottom-3 right-3 inline-flex h-10 items-center rounded-full bg-white px-3.5 text-[12px] font-bold text-[#102D24] shadow-sm cursor-pointer"
          >
            {tr('Change photo')}
          </button>
          <label className="absolute bottom-3 left-3 inline-flex h-10 items-center rounded-full bg-white px-3.5 text-[12px] font-bold text-[#102D24] shadow-sm cursor-pointer">
            {tr('Upload photo')}
            <input type="file" accept="image/*" className="sr-only" onChange={upload} disabled={busy} />
          </label>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <p className="text-[13px] font-semibold text-[#102D24]">{tr('More photos')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">{draft.photos.length} / {MAX_PHOTOS}</p>
          </div>
          <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
            {draft.photos.map((p, i) => (
              <div key={p} className="relative aspect-square">
                <img src={imageUrl(p)} alt={tr('Event photo {0}', i + 1)} className="h-full w-full rounded-[14px] object-cover" />
                <button
                  type="button"
                  disabled={busy}
                  aria-label={tr('Remove photo {0}', i + 1)}
                  onClick={() => setDraft({ photos: draft.photos.filter((x) => x !== p) })}
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#102D24] shadow-sm cursor-pointer"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
            {draft.photos.length < MAX_PHOTOS && (
              <label className={`flex aspect-square flex-col items-center justify-center rounded-[14px] border border-dashed border-[#9DB8A4] bg-[#F3F8F0] text-[11px] font-bold text-[#00543B] cursor-pointer ${busy ? 'opacity-50' : ''}`}>
                <span aria-hidden="true" className="text-[22px] font-medium leading-none">+</span>
                {tr('Add')}
                <input type="file" accept="image/*" multiple className="sr-only" aria-label={tr('Add photos')} onChange={addPhotos} disabled={busy} />
              </label>
            )}
          </div>
        </div>

        <Input label={tr('Event name')} value={draft.title} onChange={(e) => setDraft({ title: e.target.value })} required />
        <Input label={tr('Description')} value={draft.desc} onChange={(e) => setDraft({ desc: e.target.value })} required />

        <div className="grid grid-cols-2 gap-3">
          <Input label={tr('Starts')} type="date" value={draft.starts} onChange={(e) => setDraft({ starts: e.target.value, ends: e.target.value > draft.ends ? e.target.value : draft.ends })} required />
          <Input label={tr('Ends')} type="date" min={draft.starts} value={draft.ends} onChange={(e) => setDraft({ ends: e.target.value })} required />
        </div>

        <button
          type="button"
          onClick={() => navigate('/organizer/meeting-point')}
          className="flex flex-col gap-1 text-left cursor-pointer"
        >
          <span className="text-[13px] font-semibold text-[#102D24]">{tr('Location')}</span>
          <div className="flex min-h-[52px] items-center justify-between gap-2 rounded-[16px] border border-[#CDDCCF] bg-white px-4 py-2">
            <div className="min-w-0 break-words">
              <p className="text-[14px] font-semibold text-[#102D24]">{place || tr('Set the meeting point')}</p>
              <p className="text-[11px] font-medium text-[#52665D]">
                {tr('Chișinău')}
              </p>
            </div>
            <Icon name="chevron_right" size={20} className="shrink-0 text-[#52665D]" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-[16px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-[#102D24]">{tr('Age requirement')}</p>
            <p className="text-[12px] font-medium text-[#52665D]">{draft.adultsOnly ? '18+' : tr('All ages')}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            fullWidth={false}
            onClick={() => setDraft({ adultsOnly: !draft.adultsOnly })}
          >
            {tr('Edit')}
          </Button>
        </div>

        <Button type="submit" variant="primary" className="mt-3" disabled={busy}>
          {editId ? tr('Save changes') : tr('Create event')}
        </Button>
      </form>
    </PageTransition>
  );
};

// The last street filled in from the map. Kept here so it outlives the page.
let autoStreet = '';

export const MeetingPointPage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, setDraft, showToast } = useApp();
  const [street, setStreet] = useState(draft.street);
  const [landmark, setLandmark] = useState(draft.landmark);
  const [pin, setPin] = useState({ x: draft.x, y: draft.y });
  const [point, setPoint] = useState<LatLng | null>(draft.lat !== null && draft.lng !== null ? { lat: draft.lat, lng: draft.lng } : null);

  // Each change of place gets a number; a late answer to an older one is dropped.
  const change = useRef(0);

  const find = async () => {
    const n = ++change.current;
    const at = await findAddress(street);
    if (n !== change.current) return;
    if (at) setPoint(at);
    else showToast(tr('Google Maps doesn’t know that address. Tap the map instead.'), true);
  };
  const move = async (at: LatLng) => {
    const n = ++change.current;
    setPoint(at);
    setStreet((s) => (s === autoStreet ? '' : s)); // the old pin's street, never what they typed
    const name = await streetAt(at);
    if (!name || n !== change.current) return;
    autoStreet = name;
    setStreet((s) => s || name);
  };
  const typeStreet = (text: string) => {
    change.current++;
    setStreet(text);
    setPoint(null); // the pin belongs to the old street
  };

  const back = draft.id ? `/organizer/event/${draft.id}/edit` : '/organizer/create-event';

  const handleSave = () => {
    setDraft({ street: street.trim(), landmark: landmark.trim(), x: pin.x, y: pin.y, lat: point?.lat ?? null, lng: point?.lng ?? null });
    navigate(back);
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title={tr('Meeting point')} onBack={() => navigate(back)} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[780px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          {tr('SET LOCATION')}
        </h1>
        <p className="mt-1.5 text-[14px] font-medium text-[#52665D]">
          {tr('{0}, Chișinău', draft.title || tr('New event'))}
        </p>

        <div className="mt-4">
          <ChisinauMap
            height={hasGoogleMaps ? 300 : 190}
            showCityPill={false}
            showUserLocation={false}
            editablePin={pin}
            onMovePin={setPin}
            point={point}
            onMovePoint={move}
          />
          <p className="mt-2 text-center text-[12px] font-semibold text-[#00543B]">
            {tr('Tap the map to move the pin to the meeting point.')}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <Input label={tr('Street')} value={street} onChange={(e) => typeStreet(e.target.value)} />
          {hasGoogleMaps && <Button type="button" size="sm" variant="outline" disabled={!street.trim()} onClick={find}>{tr('Find the street on the map')}</Button>}
          <Input label={tr('Landmark')} value={landmark} onChange={(e) => setLandmark(e.target.value)} />
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={handleSave}>
            {tr('Use this location')}
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
