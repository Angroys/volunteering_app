import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { useApp } from '../../store/AppContext';
import type { UserRole } from '../../data/types';
import { tr } from '../../i18n/tr';

type ViewRole = Exclude<UserRole, 'admin'>;

const Pick: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }> = ({ label, children, ...props }) => (
  <label className="flex min-w-0 flex-1 flex-col gap-0.5">
    <span className="truncate text-[11px] font-semibold leading-none text-[#52665D]">{label}</span>
    <select
      className="h-[34px] w-full min-w-0 truncate rounded-[10px] border border-[#CDDCCF] bg-white px-2 text-[13px] font-bold text-[#102D24] outline-none focus:border-[#00543B]"
      {...props}
    >
      {children}
    </select>
  </label>
);

/** Admins see it everywhere outside /admin, organizers once they leave their own pages. */
export const showsViewBar = (mine: UserRole, shown: UserRole): shown is ViewRole =>
  shown !== 'admin' && (mine === 'admin' || (mine === 'organizer' && shown !== 'organizer'));

/** Which event the coordinator pages are about. Organizers and admins get to choose. */
const CoordinatorEventPick: React.FC = () => {
  const navigate = useNavigate();
  const { managed, ownLed, coordinatorEvent, setCoordinatorEvent } = useApp();
  return (
    <Pick
      label={tr('Event')}
      value={coordinatorEvent?.id ?? ''}
      onChange={(e) => { setCoordinatorEvent(e.target.value || null); navigate('/coordinator'); }}
    >
      <option value="" disabled={!ownLed.length}>{ownLed.length ? tr('My own shifts') : tr('Choose an event')}</option>
      {managed.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
    </Pick>
  );
};

/** Whose pages these are, and a way to the others. */
export const AdminViewBar: React.FC<{ role: ViewRole; sidebar?: boolean }> = ({ role, sidebar = false }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { me, coordinatorEvent, setCoordinatorEvent } = useApp();

  // Going between the organizer and coordinator pages keeps the event on screen.
  const open = (next: ViewRole) => {
    const shown = pathname.match(/^\/organizer\/event\/([^/]+)/)?.[1];
    if (next === 'coordinator' && shown) setCoordinatorEvent(shown);
    navigate(next === 'organizer' && role === 'coordinator' && coordinatorEvent ? `/organizer/event/${coordinatorEvent.id}` : `/${next}`);
  };

  return (
    <div
      role="group"
      aria-label={tr('Viewing as')}
      className={sidebar
        ? 'mb-4 flex flex-col gap-2.5 rounded-[18px] bg-[#E3F5CE] p-3'
        : 'admin-strip sticky top-0 z-40 flex items-end gap-2 bg-[#E3F5CE] px-5 pb-2 md:hidden'}
    >
      {/* On the profile the way back is in the header, next to the inbox. */}
      {!sidebar && me.role === 'admin' && !pathname.endsWith('/profile') && (
        <button type="button" onClick={() => navigate('/admin')}
          className="flex h-[34px] shrink-0 items-center gap-1 rounded-full bg-[#00543B] pl-2 pr-3 text-[13px] font-bold text-white cursor-pointer">
          <Icon name="arrow_back" size={17} /> {tr('Admin')}
        </button>
      )}
      {/* In the sidebar these sit under each other, so they must not share the height. */}
      <div className={sidebar ? 'flex flex-col gap-2.5' : 'flex min-w-0 flex-1 gap-2'}>
        <Pick label={tr('Viewing as')} value={role} onChange={(e) => open(e.target.value as ViewRole)}>
          <option value="volunteer">{tr('Volunteer')}</option>
          <option value="organizer">{tr('Organizer')}</option>
          <option value="coordinator">{tr('Coordinator')}</option>
        </Pick>
        {role === 'coordinator' && <CoordinatorEventPick />}
      </div>
    </div>
  );
};
