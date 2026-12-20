import React from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { NotConnected } from '../../components/ui/Empty';
import { PageTransition } from '../../components/ui/Overlays';
import { tr } from '../../i18n/tr';

export const FriendsPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <PageTransition className="pb-10">
      <TopBar title={tr('Friends')} onBack={() => navigate('/volunteer/profile')} />

      <main className="px-5 md:mx-auto md:max-w-[880px] md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            {tr('FRIENDS')}
          </h1>
          <Button
            size="sm"
            variant="lime"
            fullWidth={false}
            disabled
          >
            {tr('+ Add friend')}
          </Button>
        </div>

        <NotConnected>{tr('Friend invites aren’t available yet. The server has nowhere to keep them.')}</NotConnected>

        <div className="mt-6">
          <Button variant="primary" onClick={() => navigate('/volunteer')}>
            {tr('Back to events')}
          </Button>
        </div>
        </div>
      </main>

    </PageTransition>
  );
};
