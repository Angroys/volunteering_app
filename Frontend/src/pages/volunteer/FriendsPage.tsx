import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Button } from '../../components/ui/Button';
import { Input, Toggle } from '../../components/ui/Input';
import { Icon } from '../../components/ui/Icon';
import { BottomSheet, PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const FriendsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    friends,
    acceptFriend,
    declineFriend,
    addFriendByName,
    shareEventsWithFriends,
    setShareEventsWithFriends,
    showToast,
  } = useApp();

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');

  const pending = friends.filter((f) => f.status === 'pending');
  const accepted = friends.filter((f) => f.status === 'friend');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addFriendByName(newName.trim());
    setNewName('');
    setAddOpen(false);
    showToast('Friend invite sent!');
  };

  return (
    <PageTransition className="pb-10">
      <TopBar title="Friends" onBack={() => navigate('/volunteer/profile')} />

      <main className="px-5 md:mx-auto md:max-w-[880px] md:px-8 md:py-2">
        <div className="md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:p-8">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="font-display text-[36px] leading-none text-[#102D24]">
            FRIENDS
          </h1>
          <Button
            size="sm"
            variant="lime"
            fullWidth={false}
            onClick={() => setAddOpen(true)}
          >
            + Add friend
          </Button>
        </div>

        {/* Requests */}
        <AnimatePresence>
          {pending.length > 0 && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-6 overflow-hidden"
            >
              <h2 className="font-display mb-3 text-[18px] leading-none text-[#52665D]">
                REQUESTS
              </h2>
              {pending.map((req) => (
                <div
                  key={req.id}
                  className="rounded-[20px] bg-[#E3F5CE] p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-[#102D24] text-[13px] font-bold text-white">
                      {req.name.split(' ').map((w) => w[0]).join('')}
                    </div>
                    <div className="flex-1">
                      <p className="text-[16px] font-bold text-[#102D24]">{req.name}</p>
                      <p className="text-[13px] font-medium text-[#52665D]">{req.event}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        acceptFriend(req.id);
                        showToast(`${req.name} added to friends`);
                      }}
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        declineFriend(req.id);
                        showToast('Request declined');
                      }}
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </motion.section>
          )}
        </AnimatePresence>

        {/* My Friends */}
        <h2 className="font-display mb-2 text-[18px] leading-none text-[#52665D]">
          MY FRIENDS
        </h2>
        <div className="flex flex-col divide-y divide-[#DDE8DF] border-t border-b border-[#DDE8DF]">
          {accepted.map((fr) => (
            <button
              key={fr.id}
              type="button"
              onClick={() => navigate('/volunteer/chat/lia')}
              className="flex items-center gap-3.5 py-4 text-left cursor-pointer"
            >
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#F3F8F0] text-[13px] font-bold text-[#00543B]">
                {fr.name.split(' ').map((w) => w[0]).join('')}
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-bold text-[#102D24]">{fr.name}</p>
                <p className="text-[13px] font-medium text-[#52665D]">{fr.event}</p>
              </div>
              <Icon name="chat_bubble_outline" size={20} className="text-[#00543B]" />
            </button>
          ))}
        </div>

        {/* Event sharing toggle */}
        <div className="mt-6 flex items-center justify-between gap-4 rounded-[20px] bg-[#F3F8F0] p-4">
          <div>
            <p className="text-[15px] font-bold text-[#102D24]">Event sharing</p>
            <p className="mt-0.5 text-[13px] font-medium text-[#52665D]">
              Only friends can see shared events.
            </p>
          </div>
          <Toggle
            checked={shareEventsWithFriends}
            onChange={setShareEventsWithFriends}
            label="Event sharing"
          />
        </div>

        <div className="mt-6">
          <Button variant="primary" onClick={() => navigate('/volunteer')}>
            Events with friends
          </Button>
        </div>
        </div>
      </main>

      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="ADD FRIEND">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <Input
            label="Friend’s name or email"
            placeholder="e.g. Maria Rusu"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <Button type="submit" variant="primary">
            Send invite
          </Button>
        </form>
      </BottomSheet>
    </PageTransition>
  );
};
