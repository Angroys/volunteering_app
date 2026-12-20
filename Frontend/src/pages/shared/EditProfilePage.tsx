import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AvailabilityEditor } from '../../components/ui/Availability';
import { PageTransition } from '../../components/ui/Overlays';
import type { UserRole } from '../../data/types';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const EditProfilePage: React.FC<{ role: UserRole }> = ({ role }) => {
  const navigate = useNavigate();
  const { me, act } = useApp();
  const [first, setFirst] = useState(me.firstName);
  const [last, setLast] = useState(me.lastName);
  const [phone, setPhone] = useState(me.phone);
  const [age, setAge] = useState(me.age === null ? '' : String(me.age));
  const [slots, setSlots] = useState(me.slots);
  const [busy, setBusy] = useState(false);
  const back = `/${role}/profile`;
  const volunteer = role === 'volunteer';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await act(() => api('/me/profile', {
      method: 'PUT',
      body: { first_name: first.trim(), last_name: last.trim(), phone: phone.trim(), age: age ? Number(age) : null, availability: slots },
    }), tr('Profile updated'));
    setBusy(false);
    if (ok) navigate(back);
  };

  return (
    <PageTransition className="pb-12">
      <TopBar title={tr('Edit profile')} onBack={() => navigate(back)} />
      <form onSubmit={handleSave} className="flex flex-col gap-4 px-5 md:mx-auto md:max-w-[760px] md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <h1 className="font-display text-[34px] leading-none text-[#102D24]">
          {volunteer ? tr('PROFILE & AVAILABILITY') : tr('EDIT PROFILE')}
        </h1>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <Input label={tr('First name')} value={first} onChange={(e) => setFirst(e.target.value)} maxLength={80} required />
          <Input label={tr('Last name')} value={last} onChange={(e) => setLast(e.target.value)} maxLength={80} />
          <Input label={tr('Phone')} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {volunteer && <Input label={tr('Age')} type="number" min={10} max={120} value={age} onChange={(e) => setAge(e.target.value)} />}
          <Input label={tr('Email address')} value={me.email} disabled />
        </div>
        {volunteer && (
          <div className="mt-2 rounded-[22px] border border-[#DDE8DF] bg-[#F3F8F0] p-4">
            <h2 className="font-display mb-3 text-[20px] leading-none text-[#102D24]">{tr('WHEN YOU’RE FREE')}</h2>
            <AvailabilityEditor slots={slots} onChange={setSlots} />
          </div>
        )}
        <button type="button" onClick={() => navigate('/forgot-password')}
          className="-my-2.5 self-start py-2.5 text-[14px] font-bold text-[#00543B] underline underline-offset-4 cursor-pointer">
          {tr('Change password')}
        </button>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <Button type="button" variant="outline" onClick={() => navigate(back)}>{tr('Cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>{tr('Save changes')}</Button>
        </div>
      </form>
    </PageTransition>
  );
};
