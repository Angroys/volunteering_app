import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { api, ApiError } from '../../lib/api';
import { keepFriendToken } from '../../lib/friendLink';
import { useApp } from '../../store/AppContext';
import { AuthLayout } from '../auth/AuthLayout';
import { tr } from '../../i18n/tr';

/** What a friend's invite link opens, signed in or not. */
export const FriendLinkPage: React.FC = () => {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { status, act } = useApp();
  const [name, setName] = useState('');
  const [link, setLink] = useState<'checking' | 'works' | 'gone' | 'failed'>('checking');
  const [busy, setBusy] = useState(false);
  const path = encodeURIComponent(token);

  const check = useCallback(() => {
    setLink('checking');
    api<{ name: string }>(`/public/friend-link/${path}`)
      .then((r) => { setName(r.name || tr('Someone')); setLink('works'); })
      .catch((e) => setLink(e instanceof ApiError && e.status === 404 ? 'gone' : 'failed'));
  }, [path]);
  useEffect(check, [check]);

  const accept = async () => {
    setBusy(true);
    const ok = await act(() => api(`/me/friend-link/${path}/accept`, { method: 'POST' }), tr('You and {0} are friends now', name));
    setBusy(false);
    if (ok) navigate('/volunteer/friends', { replace: true });
  };
  const enter = (to: '/signup' | '/login') => {
    keepFriendToken(token);
    navigate(to, { state: { from: '/volunteer/friends' } });
  };

  const signedIn = status === 'ready';
  const title = link === 'works' ? tr('{0} wants to be friends on Relay', name)
    : link === 'gone' ? tr('This link doesn’t work any more') : tr('Couldn’t open the link');
  const text = link === 'gone' ? tr('Ask your friend for a new one.')
    : link === 'failed' ? tr('Check your connection and try again.')
      : signedIn ? tr('You’ll see each other’s events and can message each other.')
        : tr('Sign up or sign in, and you’ll be friends right away.');

  return (
    <AuthLayout onLogoClick={() => navigate('/login')}>
      <div className="flex flex-1 flex-col px-5 pb-8 pt-6 md:p-0">
        {link === 'checking' || status === 'loading' ? (
          <p role="status" className="text-[15px] font-medium text-[#52665D]">{tr('Opening the link…')}</p>
        ) : (
          <>
            <div className="mb-6 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[#E3F5CE] text-[#00543B]">
              <Icon name="person_add" size={30} />
            </div>
            <h1 className="font-display mb-3 break-words text-[38px] uppercase leading-[1.05] text-[#102D24]">{title}</h1>
            <p className="text-[15px] font-medium leading-relaxed text-[#52665D]">{text}</p>
            <div className="mt-auto flex flex-col gap-2.5 pt-10">
              {link === 'failed' && <Button onClick={check}>{tr('Try again')}</Button>}
              {link === 'gone' && <Button onClick={() => navigate('/login')}>{tr('Open Relay')}</Button>}
              {link === 'works' && signedIn && <Button disabled={busy} onClick={accept}>{tr('Become friends')}</Button>}
              {link === 'works' && !signedIn && (
                <>
                  <Button onClick={() => enter('/signup')}>{tr('Create account')}</Button>
                  <Button variant="outline" onClick={() => enter('/login')}>{tr('Sign in')}</Button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  );
};
