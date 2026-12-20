import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { Toggle } from '../../components/ui/Input';
import type { ShiftItem } from '../../data/types';
import { api } from '../../lib/api';
import { useApp } from '../../store/AppContext';
import { dispatchBrowserNotification, downloadJsonFile, isPushSupported, requestPushPermission } from '../../utils/notifications';

/** Edit, download and delete: the same on every profile page. */
export const AccountActions: React.FC = () => {
  const navigate = useNavigate();
  const { me, act, signOut, showToast } = useApp();
  const [deleting, setDeleting] = useState(false);

  const download = () =>
    act(async () => downloadJsonFile('relay-my-data.json', await api('/me/export')), 'Your data was downloaded');
  const remove = async () => {
    try {
      await api('/me', { method: 'DELETE' });
    } catch (e) {
      return showToast(e instanceof Error ? e.message : 'Something went wrong');
    }
    await signOut();
  };

  return (
    <div className="mt-6 flex flex-col gap-2.5">
      <Button variant="primary" onClick={() => navigate(`/${me.role}/profile/edit`)}>Edit profile</Button>
      <div className="grid grid-cols-2 gap-2.5">
        <Button size="md" variant="outline" onClick={download}>Download my data</Button>
        <Button size="md" variant="danger" onClick={() => setDeleting(true)}>Delete account</Button>
      </div>
      <ConfirmSheet open={deleting} onClose={() => setDeleting(false)} title="DELETE ACCOUNT?"
        confirm="Delete account" keep="Keep account" onConfirm={remove}>
        Your name, contact details and upcoming shifts are removed. This can’t be undone.
      </ConfirmSheet>
    </div>
  );
};

/** Pop-up notifications from the browser, while Relay is open in a tab. */
export const PushToggle: React.FC = () => {
  const { push, setPush, showToast } = useApp();
  const change = async (on: boolean) => {
    if (!on) return setPush(false);
    if (!isPushSupported()) return showToast('This browser has no notifications');
    if ((await requestPushPermission()) !== 'granted') return showToast('Allow notifications in your browser first');
    setPush(true);
    dispatchBrowserNotification('Relay', 'You’ll see new shift updates here.');
  };
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-[15px] font-semibold text-[#102D24]">Browser notifications</p>
        <p className="text-[12px] font-medium text-[#52665D]">Work while Relay is open in a tab</p>
      </div>
      <Toggle checked={push} onChange={change} label="Browser notifications" />
    </div>
  );
};

export const LeaveSheet: React.FC<{ shift: ShiftItem | null; onClose: () => void }> = ({ shift, onClose }) => {
  const { act } = useApp();
  return (
    <ConfirmSheet open={!!shift} onClose={onClose} title="LEAVE SHIFT?" confirm="Leave shift" keep="Stay"
      onConfirm={() => act(() => api(`/me/shifts/${shift!.id}`, { method: 'DELETE' }), 'You left the shift')}>
      Your spot on {shift?.role}, {shift?.eventTitle} opens up for someone else and the coordinator is told.
    </ConfirmSheet>
  );
};
