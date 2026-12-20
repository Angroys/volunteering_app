import React, { useState } from 'react';
import { DAYS, type Slot } from '../../lib/format';
import { Button } from './Button';
import { Icon } from './Icon';
import { Input, Select } from './Input';
import { tr } from '../../i18n/tr';

const dayName = (d: number) => (d < 0 ? tr('Any day') : tr(DAYS[d]));

/** List of time slots with add and remove. */
export const AvailabilityEditor: React.FC<{ slots: Slot[]; onChange: (slots: Slot[]) => void }> = ({ slots, onChange }) => {
  const [day, setDay] = useState('5');
  const [from, setFrom] = useState('08:00');
  const [until, setUntil] = useState('16:00');
  const bad = !from || !until || until <= from;

  return (
    <div className="flex flex-col gap-3">
      {slots.length === 0 && (
        <p className="text-[13px] font-medium text-[#52665D]">{tr('No times yet. Auto-assign skips people without any.')}</p>
      )}
      {slots.map((s, i) => (
        <div key={`${s.weekday}-${s.start}-${i}`} className="flex items-center justify-between rounded-[14px] border border-[#DDE8DF] bg-white px-3.5 py-1.5">
          <span className="text-[14px] font-bold text-[#102D24]">{dayName(s.weekday)}  ·  {s.start} – {s.end}</span>
          <button
            type="button"
            aria-label={tr('Remove {0} {1}', dayName(s.weekday), s.start)}
            onClick={() => onChange(slots.filter((_, k) => k !== i))}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
          >
            <Icon name="delete" size={17} />
          </button>
        </div>
      ))}
      <Select label={tr('Day')} value={day} onChange={(e) => setDay(e.target.value)}>
        <option value="-1">{tr('Any day')}</option>
        {DAYS.map((d, i) => <option key={d} value={i}>{tr(d)}</option>)}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Input label={tr('Free from')} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label={tr('Free until')} type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
      </div>
      <Button type="button" size="sm" variant="lime" disabled={bad}
        onClick={() => onChange([...slots, { weekday: Number(day), start: from, end: until }])}>
        {tr('Add time')}
      </Button>
    </div>
  );
};
