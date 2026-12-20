import React, { useCallback, useEffect, useState } from 'react';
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
import { friendUrl } from '../../lib/friendLink';
import { useApp } from '../../store/AppContext';
import { useI18n } from '../../i18n/I18nContext';
import { tr } from '../../i18n/tr';

interface Suggestion { id: string; name: string; same_shifts: number; event: string; mutual: number }
const why = (s: Suggestion) =>
  [s.same_shifts ? tr('Same shift: {0}', s.event) : tr('Same event: {0}', s.event), s.mutual ? tr('Friends in common: {0}', s.mutual) : ''].filter(Boolean).join('  ·  ');

const plans = (f: Friend) =>
  !f.shares ? tr('Keeps their events private')
    : f.shifts.length ? f.shifts.slice(0, 2).map((s) => `${s.event}, ${fmtDate(s.starts_at)}`).join('  ·  ')
      : tr('No upcoming events');

export const FriendsPage: React.FC = () => {
  const navigate = useNavigate();
  const { friends, friendRequests, sharesEvents, act, showToast } = useApp();
  const { t } = useI18n();
  const [addOpen, setAddOpen] = useState(false);
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Friend | null>(null);

  const [link, setLink] = useState('');
  const [linkFailed, setLinkFailed] = useState(false);
  const [replacing, setReplacing] = useState(false);

  // Loaded with the page: phones open the share sheet only straight from a tap.
  const loadLink = useCallback(() => {
    setLinkFailed(false);
    api<{ token: string }>('/me/friend-link').then((r) => setLink(friendUrl(r.token))).catch(() => setLinkFailed(true));
  }, []);
  useEffect(loadLink, [loadLink]);

  // Loaded again when the friends change: someone added leaves the list.
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const known = [...friends, ...friendRequests].map((f) => f.id).join();
  const loadSuggestions = useCallback(() => {
    api<{ suggestions: Suggestion[] }>('/me/friend-suggestions').then((r) => setSuggestions(r.suggestions)).catch(() => {});
  }, []);
  useEffect(loadSuggestions, [loadSuggestions, known]);
  const ask = async (s: Suggestion) => {
    setBusy(true);
    await act(() => api('/me/friends', { body: { who: s.id } }), tr('Friend request sent to {0}', s.name));
    loadSuggestions();
    setBusy(false);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      showToast(tr('Link copied'));
      setAddOpen(false);
    } catch {
      showToast(tr('Couldn’t copy. Select the link and copy it by hand.'), true);
    }
  };
  const shareLink = () =>
    navigator.share({ text: tr('Let’s be friends on Relay'), url: link }).catch((e: Error) => {
      if (e.name !== 'AbortError') void copyLink(); // closing the sheet is not a failure
    });
  const replaceLink = () =>
    act(async () => {
      const r = await api<{ token: string }>('/me/friend-link', { method: 'POST' });
      setLink(friendUrl(r.token));
    }, tr('Your new link is ready'));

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

          <section className="mb-6 rounded-[20px] bg-[#F3F8F0] p-4">
            <h2 className="font-display text-[18px] leading-none text-[#102D24]">{tr('INVITE WITH A LINK')}</h2>
            <p className="mt-2 text-[13px] font-medium text-[#52665D]">{tr('Works for anyone, even without an account. Whoever opens it can become your friend right away.')}</p>
            {linkFailed ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p role="alert" className="text-[13px] font-semibold text-[#B91C1C]">{tr('Couldn’t load your link.')}</p>
                <Button size="sm" variant="outline" fullWidth={false} onClick={loadLink}>{tr('Try again')}</Button>
              </div>
            ) : (
              <>
                <p className="mt-3 min-h-[42px] select-all break-all rounded-[14px] border border-[#DDE8DF] bg-white px-3 py-2.5 text-[13px] font-semibold text-[#102D24]">{link}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <Button size="sm" variant="primary" fullWidth={false} disabled={!link} onClick={copyLink}>{tr('Copy link')}</Button>
                  {'share' in navigator && <Button size="sm" variant="outline" fullWidth={false} disabled={!link} onClick={shareLink}>{tr('Share')}</Button>}
                  <button type="button" disabled={!link} onClick={() => setReplacing(true)}
                    className="min-h-10 px-2 text-[13px] font-bold text-[#00543B] underline underline-offset-4 cursor-pointer">{tr('New link')}</button>
                </div>
              </>
            )}
          </section>

          {friendRequests.length > 0 && (
            <section className="mb-6">
              <h2 className="font-display mb-3 text-[18px] leading-none text-[#52665D]">{t('friends.requests')}</h2>
              <div className="flex flex-col gap-2.5">
                {friendRequests.map((f) => (
                  <div key={f.id} className="rounded-[20px] bg-[#E3F5CE] p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[13px] font-bold text-white">{initials(f.name)}</div>
                      <p className="min-w-0 break-words text-[16px] font-bold text-[#102D24]">{f.name}</p>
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

          {suggestions.length > 0 && (
            <section className="mt-6">
              <h2 className="font-display mb-2 text-[18px] leading-none text-[#52665D]">{tr('PEOPLE YOU MAY KNOW')}</h2>
              <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
                {suggestions.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex items-center gap-3.5 py-4">
                    <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#E3F5CE] text-[13px] font-bold text-[#00543B]">{initials(s.name)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[15px] font-bold text-[#102D24]">{s.name}</p>
                      <p className="text-[13px] font-medium text-[#52665D]">{why(s)}</p>
                    </div>
                    <Button size="sm" variant="lime" fullWidth={false} disabled={busy} aria-label={tr('Add {0}', s.name)} onClick={() => ask(s)}>{tr('Add')}</Button>
                  </div>
                ))}
              </div>
            </section>
          )}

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
      <ConfirmSheet open={replacing} onClose={() => setReplacing(false)} title={tr('GET A NEW LINK?')} confirm={tr('New link')} keep={tr('Cancel')} onConfirm={replaceLink}>
        {tr('The old link stops working. The friends you have stay.')}
      </ConfirmSheet>
      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title={t('friends.addSheetTitle')}>
        <form onSubmit={add} className="flex flex-col gap-4">
          <Input label={t('friends.nameOrEmail')} placeholder={t('friends.placeholder')} value={who} onChange={(e) => setWho(e.target.value)} required />
          <p className="text-[12px] font-medium text-[#52665D]">{tr('A name works for people on the same events as you. For anyone else, use their email.')}</p>
          <Button type="submit" variant="primary" disabled={busy || !who.trim()}>{t('friends.sendInvite')}</Button>
          <div className="border-t border-[#DDE8DF] pt-4 text-[13px] font-medium text-[#52665D]">
            <p>{tr('No Relay account yet? Send them your invite link.')}</p>
            <Button type="button" size="sm" variant="outline" fullWidth={false} className="mt-3" disabled={!link} onClick={copyLink}>{tr('Copy link')}</Button>
          </div>
        </form>
      </BottomSheet>
    </PageTransition>
  );
};
