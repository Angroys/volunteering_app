import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { Toggle } from '../../components/ui/Input';
import { HOME, type ShiftItem, type UserRole } from '../../data/types';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { dispatchBrowserNotification, downloadJsonFile, isPushSupported, requestPushPermission } from '../../utils/notifications';
import { tr } from '../../i18n/tr';

const SWITCH: Record<UserRole, string> = {
  volunteer: 'Switch to volunteer', coordinator: 'Switch to coordinator', organizer: 'Switch to organizer', admin: 'Switch to admin',
};

/** Staff volunteer too: this goes between their own pages and the volunteer ones. */
const SwitchView: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { me } = useApp();
  if (me.role === 'volunteer') return null;
  return (
    <>
      {(['volunteer', me.role] as const).filter((r) => !pathname.startsWith(`/${r}/`)).map((r) => (
        <Button key={r} variant="outline" onClick={() => navigate(HOME[r])}>{tr(SWITCH[r])}</Button>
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
      return showToast(e instanceof Error ? e.message : tr('Something went wrong'));
    }
    await signOut();
  };

  return (
    <div className="mt-6 flex flex-col gap-2.5">
      <Button variant="primary" onClick={() => navigate(`/${me.role}/profile/edit`)}>{tr('Edit profile')}</Button>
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

/** Pop-up notifications from the browser, while Relay is open in a tab. */
export const PushToggle: React.FC = () => {
  const { push, setPush, showToast } = useApp();
  const change = async (on: boolean) => {
    if (!on) return setPush(false);
    if (!isPushSupported()) return showToast(tr('This browser has no notifications'));
    if ((await requestPushPermission()) !== 'granted') return showToast(tr('Allow notifications in your browser first'));
    setPush(true);
    dispatchBrowserNotification('Relay', tr('You’ll see new shift updates here.'));
  };
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-[15px] font-semibold text-[#102D24]">{tr('Browser notifications')}</p>
        <p className="text-[12px] font-medium text-[#52665D]">{tr('Work while Relay is open in a tab')}</p>
      </div>
      <Toggle checked={push} onChange={change} label={tr('Browser notifications')} />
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
