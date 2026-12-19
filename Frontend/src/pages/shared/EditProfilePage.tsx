import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { AvailabilitySlot, UserRole } from '../../data/mockData';
import { useApp } from '../../store/AppContext';

const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Any'];
const ROLES = ['Logistics', 'Registration', 'Distribution', 'Info point', 'Site support', 'Any role'];

interface EditProfilePageProps {
  role: UserRole;
}

export const EditProfilePage: React.FC<EditProfilePageProps> = ({ role }) => {
  const navigate = useNavigate();
  const { profiles, updateUserProfile, showToast } = useApp();
  const profile = profiles[role];

  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [city, setCity] = useState(profile.city);
  const [age, setAge] = useState(String(profile.age));
  const [organization, setOrganization] = useState(profile.organization);
  const [preferredRole, setPreferredRole] = useState(profile.preferredRole);
  const [slots, setSlots] = useState<AvailabilitySlot[]>(profile.availabilitySlots);

  const [newDay, setNewDay] = useState('Sat');
  const [newFrom, setNewFrom] = useState('08:00');
  const [newUntil, setNewUntil] = useState('16:00');

  const backRoute =
    role === 'volunteer'
      ? '/volunteer/profile'
      : role === 'organizer'
      ? '/organizer/profile'
      : '/coordinator/profile';

  const handleAddSlot = () => {
    setSlots((prev) => [
      ...prev,
      { id: `av-${Date.now()}`, day: newDay, from: newFrom, until: newUntil },
    ]);
  };

  const handleRemoveSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile(role, {
      name: name.trim() || profile.name,
      email: email.trim() || profile.email,
      phone: phone.trim(),
      city: city.trim(),
      age: Math.max(14, Math.min(99, Number(age) || 18)),
      organization: organization.trim(),
      preferredRole,
      availabilitySlots: role === 'volunteer' ? slots : profile.availabilitySlots,
    });
    showToast('Profile updated!');
    navigate(backRoute);
  };

  return (
    <PageTransition className="pb-12">
      <TopBar title="Edit profile" onBack={() => navigate(backRoute)} />

      <form
        onSubmit={handleSave}
        className="flex flex-col gap-4 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8"
      >
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {role === 'volunteer' ? 'PROFILE & AVAILABILITY' : 'EDIT PROFILE'}
        </h1>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
          {role === 'volunteer' ? (
            <>
              <Input
                label="Age"
                type="number"
                min={14}
                max={99}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
              />
              <div className="flex flex-col gap-[6px]">
                <label className="text-[13px] font-semibold text-[#102D24]">
                  Preferred role
                </label>
                <select
                  value={preferredRole}
                  onChange={(e) => setPreferredRole(e.target.value)}
                  className="h-[52px] rounded-[16px] border border-[#CDDCCF] bg-white px-3 text-[15px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div className="md:col-span-2">
              <Input
                label="Organization"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
              />
            </div>
          )}
        </div>

        {role === 'volunteer' && (
          <div className="mt-2 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <h2 className="font-display text-[20px] leading-none text-[#102D24]">
              AVAILABILITY
            </h2>
            <p className="mt-1 text-[13px] font-medium text-[#52665D]">
              Auto-assign uses these time slots to match you with shifts.
            </p>

            {slots.length === 0 ? (
              <p className="mt-3 rounded-[14px] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] font-semibold text-[#B91C1C]">
                No availability added yet — auto-assign will skip your profile until you add a slot.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between rounded-[14px] border border-[#DDE8DF] bg-white px-3.5 py-2.5"
                  >
                    <span className="text-[14px] font-bold text-[#102D24]">
                      {slot.day}  ·  {slot.from} – {slot.until}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(slot.id)}
                      aria-label="Remove slot"
                      className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <Icon name="delete" size={17} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2">
              <select
                value={newDay}
                onChange={(e) => setNewDay(e.target.value)}
                className="h-[42px] rounded-[12px] border border-[#CDDCCF] bg-white px-2.5 text-[13px] font-semibold text-[#102D24]"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={newFrom}
                onChange={(e) => setNewFrom(e.target.value)}
                className="h-[42px] rounded-[12px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-medium text-[#102D24]"
              />
              <input
                type="time"
                value={newUntil}
                onChange={(e) => setNewUntil(e.target.value)}
                className="h-[42px] rounded-[12px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-medium text-[#102D24]"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="lime"
              className="mt-3"
              onClick={handleAddSlot}
            >
              + Add availability slot
            </Button>
          </div>
        )}

        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <Button type="button" variant="outline" onClick={() => navigate(backRoute)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save changes
          </Button>
        </div>
      </form>
    </PageTransition>
  );
};
