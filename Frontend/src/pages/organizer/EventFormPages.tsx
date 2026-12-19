import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ChisinauMap } from '../../components/ui/ChisinauMap';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const CreateEventPage: React.FC = () => {
  const navigate = useNavigate();
  const { draftLocation, addEvent, showToast } = useApp();
  const [title, setTitle] = useState('Valea Morilor cleanup');
  const [desc, setDesc] = useState('Collect litter along the lakeshore.');
  const [starts, setStarts] = useState('19 Dec 2026');
  const [ends, setEnds] = useState('19 Dec 2026');
  const [ageReq, setAgeReq] = useState<'All ages' | '18+'>('All ages');
  const [photo, setPhoto] = useState('/images/valea-morilor.png');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addEvent({
      title,
      dateShort: starts.slice(0, 6),
      timeRange: '08:00 – 12:00',
      duration: '4 h',
      city: 'Chișinău',
      meetingPoint: `${draftLocation.landmark} · ${draftLocation.street}`,
      street: draftLocation.street,
      landmark: draftLocation.landmark,
      role: 'Logistics',
      taskDescription: desc,
      image: photo,
      registered: 0,
      min: 10,
      max: 15,
      ageRestriction: ageReq === '18+' ? '18+' : undefined,
      withFriends: true,
      shiftsCovered: 0,
      totalShifts: 2,
    });
    showToast('Event created!');
    navigate('/organizer/event/valea-morilor');
  };

  return (
    <PageTransition className="pb-10">
      <TopBar title="Create event" onBack={() => navigate('/organizer')} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="relative h-[112px] w-full overflow-hidden rounded-[20px]">
          <img src={photo} alt="Event cover" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() =>
              setPhoto((p) =>
                p.includes('valea-morilor') ? '/images/food-drive.png' : '/images/valea-morilor.png'
              )
            }
            className="absolute bottom-3 right-3 inline-flex h-[36px] items-center rounded-full bg-white px-3.5 text-[12px] font-bold text-[#102D24] shadow-sm cursor-pointer"
          >
            Edit photo
          </button>
        </div>

        <Input label="Event name" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <Input label="Description" value={desc} onChange={(e) => setDesc(e.target.value)} required />

        <div className="grid grid-cols-2 gap-3">
          <Input label="Starts" value={starts} onChange={(e) => setStarts(e.target.value)} />
          <Input label="Ends" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </div>

        <button
          type="button"
          onClick={() => navigate('/organizer/meeting-point')}
          className="flex flex-col gap-1 text-left cursor-pointer"
        >
          <span className="text-[13px] font-semibold text-[#102D24]">Location</span>
          <div className="flex h-[52px] items-center justify-between rounded-[16px] border border-[#CDDCCF] bg-white px-4">
            <div>
              <p className="text-[14px] font-semibold text-[#102D24]">Valea Morilor, Chișinău</p>
              <p className="text-[11px] font-medium text-[#52665D]">
                {draftLocation.landmark} · {draftLocation.street}
              </p>
            </div>
            <Icon name="chevron_right" size={20} className="text-[#52665D]" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-[16px] border border-[#DDE8DF] bg-[#F3F8F0] px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-[#102D24]">Age requirement</p>
            <p className="text-[12px] font-medium text-[#52665D]">{ageReq}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            fullWidth={false}
            onClick={() => setAgeReq((prev) => (prev === 'All ages' ? '18+' : 'All ages'))}
          >
            Edit
          </Button>
        </div>

        <Button type="submit" variant="primary" className="mt-3">
          Create event
        </Button>
      </form>
    </PageTransition>
  );
};

export const MeetingPointPage: React.FC = () => {
  const navigate = useNavigate();
  const { draftLocation, setDraftLocation, showToast } = useApp();
  const [street, setStreet] = useState(draftLocation.street);
  const [landmark, setLandmark] = useState(draftLocation.landmark);
  const [pin, setPin] = useState({ x: draftLocation.x, y: draftLocation.y });

  const handleSave = () => {
    setDraftLocation({ street, landmark, x: pin.x, y: pin.y });
    showToast('Meeting point updated');
    navigate('/organizer/create-event');
  };

  return (
    <PageTransition className="flex flex-col pb-8">
      <TopBar title="Meeting point" onBack={() => navigate('/organizer/create-event')} />

      <main className="flex flex-1 flex-col px-5 md:mx-auto md:max-w-[780px] md:w-full md:flex-none md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[36px] leading-none text-[#102D24]">
          SET LOCATION
        </h1>
        <p className="mt-1.5 text-[14px] font-medium text-[#52665D]">
          Valea Morilor, Chișinău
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
            Tap the map to move the pin to the meeting point.
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <Input label="Street" value={street} onChange={(e) => setStreet(e.target.value)} />
          <Input label="Landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} />
        </div>

        <div className="mt-auto pt-8">
          <Button variant="primary" onClick={handleSave}>
            Use this location
          </Button>
        </div>
      </main>
    </PageTransition>
  );
};
