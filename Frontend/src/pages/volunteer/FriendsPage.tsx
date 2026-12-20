import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { ConfirmSheet } from '../../components/ui/ConfirmSheet';
import { Input, Toggle } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import type { Friend } from '../../data/types';
import { api } from '../../lib/api';
import { fmtDate, initials } from '../../lib/format';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { tr } from '../../i18n/tr';

const plans = (f: Friend) =>
  !f.shares ? tr('Keeps their events private')
    : f.shifts.length ? f.shifts.slice(0, 2).map((s) => `${s.event}, ${fmtDate(s.starts_at)}`).join('  ·  ')
      : tr('No upcoming events');

export const FriendsPage: React.FC = () => {
  const navigate = useNavigate();
  const { friends, friendRequests, sharesEvents, act } = useApp();
  const { t } = useI18n();
  const [addOpen, setAddOpen] = useState(false);
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Friend | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await act(
      () => api('/me/friends', { body: { who: who.trim() } }),
      tr('If they have an account, they’ll get your request.')
    );
    setBusy(false);
    if (ok) { setWho(''); setAddOpen(false); }
  };
  const answer = (f: Friend, accept: boolean) =>
    act(() => api(`/me/friends/${f.id}`, { body: { accept } }), accept ? t('toast.friendAdded', { name: f.name }) : t('toast.requestDeclined'));

  return (
    <PageTransition className="pb-10">
      <TopBar title={tr('Friends')} onBack={() => navigate('/volunteer/profile')} />

      <main className="px-5 md:mx-auto md:max-w-[880px] md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h1 className="font-display text-[36px] leading-none text-[#102D24]">{t('friends.title')}</h1>
            <Button size="sm" variant="lime" fullWidth={false} onClick={() => setAddOpen(true)}>{t('friends.addBtn')}</Button>
          </div>

          {friendRequests.length > 0 && (
            <section className="mb-6">
              <h2 className="font-display mb-3 text-[18px] leading-none text-[#52665D]">{t('friends.requests')}</h2>
              <div className="flex flex-col gap-2.5">
                {friendRequests.map((f) => (
                  <div key={f.id} className="rounded-[20px] bg-[#E3F5CE] p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#102D24] text-[13px] font-bold text-white">{initials(f.name)}</div>
                      <p className="text-[16px] font-bold text-[#102D24]">{f.name}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <Button size="sm" variant="primary" onClick={() => answer(f, true)}>{tr('Accept')}</Button>
                      <Button size="sm" variant="outline" onClick={() => answer(f, false)}>{tr('Decline')}</Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <h2 className="font-display mb-2 text-[18px] leading-none text-[#52665D]">{t('friends.myFriends')}</h2>
          <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
            {friends.length === 0 && <p className="py-4 text-[13px] font-medium text-[#52665D]">{tr('Nobody yet. Add someone by name or email.')}</p>}
            {friends.map((f) => (
              <div key={f.id} className="flex items-center gap-3.5 py-4">
                <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[13px] font-bold text-[#00543B]">{initials(f.name)}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-[#102D24]">{f.name}</p>
                  <p className="truncate text-[13px] font-medium text-[#52665D]">{plans(f)}</p>
                </div>
                <button type="button" aria-label={tr('Message {0}', f.name)} onClick={() => navigate(`/volunteer/chat/${f.id}`)}
                  className="flex h-[40px] w-[40px] items-center justify-center text-[#00543B] cursor-pointer">
                  <Icon name="chat_bubble_outline" size={20} />
                </button>
                <button type="button" aria-label={tr('Remove {0}', f.name)} onClick={() => setRemoving(f)}
                  className="flex h-[40px] w-[40px] items-center justify-center text-[#52665D] cursor-pointer">
                  <Icon name="person_remove" size={20} />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-4 rounded-[20px] bg-[#F3F8F0] p-4">
            <div>
              <p className="text-[15px] font-bold text-[#102D24]">{t('friends.eventSharing')}</p>
              <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">{t('friends.eventSharingDesc')}</p>
            </div>
            <Toggle checked={sharesEvents} label={t('friends.eventSharing')}
              onChange={(on) => act(() => api('/me/settings', { method: 'PUT', body: { share_events: on } }))} />
          </div>

          <div className="mt-6">
            <Button variant="primary" onClick={() => navigate('/volunteer?friends=1')}>{t('friends.eventsWithFriends')}</Button>
          </div>
        </div>
      </main>

      <ConfirmSheet open={!!removing} onClose={() => setRemoving(null)} title={tr('REMOVE FRIEND?')} confirm={tr('Remove')} keep={tr('Cancel')}
        onConfirm={() => act(() => api(`/me/friends/${removing!.id}`, { method: 'DELETE' }), tr('Friend removed'))}>
        {tr('You and {0} stop seeing each other’s events.', removing?.name)}
      </ConfirmSheet>
      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title={t('friends.addSheetTitle')}>
        <form onSubmit={add} className="flex flex-col gap-4">
          <Input label={t('friends.nameOrEmail')} placeholder={t('friends.placeholder')} value={who} onChange={(e) => setWho(e.target.value)} required />
          <p className="text-[12px] font-medium text-[#52665D]">{tr('A name works for people on the same events as you. For anyone else, use their email.')}</p>
          <Button type="submit" variant="primary" disabled={busy || !who.trim()}>{t('friends.sendInvite')}</Button>
        </form>
      </BottomSheet>
    </PageTransition>
  );
};
