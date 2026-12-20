import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { Toggle } from '../../components/ui/Input';
import { HOME, type ShiftItem, type UserRole } from '../../data/types';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { disablePush, enablePush, needsHomeScreen, pushIsOn } from '../../lib/push';
import { downloadJsonFile } from '../../utils/notifications';
import { tr } from '../../i18n/tr';

const SWITCH: Record<UserRole, string> = {
  volunteer: 'Switch to volunteer', coordinator: 'Switch to coordinator', organizer: 'Switch to organizer', admin: 'Switch to admin',
};

/** Staff volunteer too: this goes between their own pages and the volunteer ones. */
const SwitchView: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { me, activeEvent, coordinatorEvent, ownLed, setCoordinatorEvent } = useApp();
  if (me.role === 'volunteer') return null;
  const views: UserRole[] = ['volunteer', 'coordinator', 'organizer', 'admin'];
  const open = (r: UserRole) => {
    // Someone who runs no shift sees the event they were working on.
    if (r === 'coordinator' && !coordinatorEvent && !ownLed.length && activeEvent) setCoordinatorEvent(activeEvent.id);
    navigate(HOME[r]);
  };
  return (
    <>
      {views.slice(0, views.indexOf(me.role) + 1).filter((r) => !pathname.startsWith(`/${r}/`)).map((r) => (
        <Button key={r} variant="outline" onClick={() => open(r)}>{tr(SWITCH[r])}</Button>
      ))}
    </>
  );
};

/** Edit, download and delete: the same on every profile page. */
export const AccountActions: React.FC = () => {
  const navigate = useNavigate();
  const { me, act, signOut, showToast } = useApp();
  const [deleting, setDeleting] = useState(false);

  const download = () =>
    act(async () => downloadJsonFile('relay-my-data.json', await api('/me/export')), tr('Your data was downloaded'));
  const remove = async () => {
    try {
      await api('/me', { method: 'DELETE' });
    } catch (e) {
      return showToast(e instanceof Error ? e.message : tr('Something went wrong'), true);
    }
    await signOut();
  };

  return (
    <div className="mt-6 flex flex-col gap-2.5">
      <Button variant="primary" onClick={() => navigate(`/${me.role === 'admin' ? 'organizer' : me.role}/profile/edit`)}>{tr('Edit profile')}</Button>
      <SwitchView />
      <div className="grid grid-cols-2 gap-2.5">
        <Button size="md" variant="outline" onClick={download}>{tr('Download my data')}</Button>
        <Button size="md" variant="danger" onClick={() => setDeleting(true)}>{tr('Delete account')}</Button>
      </div>
      <ConfirmSheet open={deleting} onClose={() => setDeleting(false)} title={tr('DELETE ACCOUNT?')}
        confirm={tr('Delete account')} keep={tr('Keep account')} onConfirm={remove}>
        {tr('Your name, contact details and upcoming shifts are removed. This can’t be undone.')}
      </ConfirmSheet>
    </div>
  );
};

/** Notifications on this phone or computer, also with Relay closed. */
export const PushToggle: React.FC = () => {
  const { showToast } = useApp();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushIsOn().then(setOn).catch(() => {}); }, []);

  const change = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await (next ? enablePush() : disablePush());
      if (next) showToast(tr('Notifications are on for this device'));
    } catch (e) {
      showToast(tr(e instanceof Error ? e.message : 'Something went wrong'), true);
    }
    setOn(await pushIsOn().catch(() => false));
    setBusy(false);
  };
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-[15px] font-semibold text-[#102D24]">{tr('Notifications on this device')}</p>
        <p className="text-[12px] font-medium text-[#52665D]">
          {needsHomeScreen() ? tr('On iPhone: tap Share, Add to Home Screen, then open Relay from there') : tr('They arrive even when Relay is closed')}
        </p>
      </div>
      <Toggle checked={on} onChange={change} label={tr('Notifications on this device')} />
    </div>
  );
};

export const LeaveSheet: React.FC<{ shift: ShiftItem | null; onClose: () => void }> = ({ shift, onClose }) => {
  const { act } = useApp();
  return (
    <ConfirmSheet open={!!shift} onClose={onClose} title={tr('LEAVE SHIFT?')} confirm={tr('Leave shift')} keep={tr('Stay')}
      onConfirm={() => act(() => api(`/me/shifts/${shift!.id}`, { method: 'DELETE' }), tr('You left the shift'))}>
      {tr('Your spot on {0}, {1} opens up for someone else and the coordinator is told.', shift?.role, shift?.eventTitle)}
    </ConfirmSheet>
  );
};
