import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { getInitials } from '../../utils/notifications';

export const ChatPage: React.FC = () => {
  const { thread = 'coordinator' } = useParams();
  const navigate = useNavigate();
  const { messages, sendMessage, notifications, markNotificationRead, profiles } = useApp();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const isLia = thread === 'lia';
  const canonicalKey = isLia ? 'lia' : 'artiom';
  const coordName = profiles.coordinator.name;
  const coordShort = coordName.split(' ')[0] + (coordName.split(' ')[1] ? ` ${coordName.split(' ')[1][0]}.` : '');

  const contact = isLia
    ? {
        header: 'Shift partner',
        initials: 'LD',
        name: 'Lia D.',
        sub: 'Volunteer  ·  Split shift',
        meta: 'Sat, 19 Dec  ·  Shared spot',
      }
    : {
        header: 'Coordinator',
        initials: getInitials(coordName),
        name: coordShort,
        sub: 'Coordinator  ·  Logistics (shared 1:1 thread)',
        meta: 'Sat, 19 Dec  ·  Logistics',
      };

  const threadMessages = messages[canonicalKey] ?? [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, canonicalKey]);

  // Mark matching message notifications as read when opening the thread
  useEffect(() => {
    const targetPath = isLia ? '/volunteer/chat/lia' : '/volunteer/chat/coordinator';
    notifications
      .filter((n) => n.audience === 'volunteer' && !n.read && (n.to === targetPath || (!isLia && n.to === '/volunteer/chat/irina')))
      .forEach((n) => markNotificationRead(n.id));
  }, [canonicalKey, isLia, notifications, markNotificationRead]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendMessage(canonicalKey, text.trim(), 'volunteer');
    setText('');
  };

  const threads = [
    {
      id: 'coordinator',
      key: 'artiom',
      initials: getInitials(coordName),
      name: coordShort,
      sub: 'Coordinator  ·  Logistics',
    },
    {
      id: 'lia',
      key: 'lia',
      initials: 'LD',
      name: 'Lia D.',
      sub: 'Volunteer  ·  Split shift',
    },
  ];

  const hasUnreadFor = (tId: string) =>
    notifications.some(
      (n) =>
        n.audience === 'volunteer' &&
        !n.read &&
        (n.to === `/volunteer/chat/${tId}` || (tId === 'coordinator' && n.to === '/volunteer/chat/irina'))
    );

  return (
    <PageTransition className="flex h-[100dvh] flex-col md:p-6 md:h-[100dvh]">
      <div className="flex flex-1 flex-col min-h-0 md:mx-auto md:w-full md:max-w-[980px] md:grid md:grid-cols-12 md:overflow-hidden md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:shadow-[0_18px_50px_-24px_rgba(16,45,36,0.1)]">
        {/* Desktop Conversation List */}
        <aside className="hidden md:flex md:col-span-4 md:flex-col border-r border-[#DDE8DF] bg-[#F3F8F0]/55 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] leading-none text-[#102D24]">
              MESSAGES
            </h2>
            <button
              type="button"
              onClick={() => navigate('/volunteer/notifications')}
              className="text-[12px] font-bold text-[#00543B] cursor-pointer"
            >
              Inbox
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {threads.map((t) => {
              const active = (isLia ? 'lia' : 'coordinator') === t.id;
              const lastMsg = (messages[t.key] ?? []).slice(-1)[0];
              const unread = hasUnreadFor(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(`/volunteer/chat/${t.id}`)}
                  className={`flex items-center gap-3 rounded-[18px] p-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-white border border-[#DDE8DF] shadow-xs' : 'hover:bg-white/60'
                  }`}
                >
                  <div className="relative flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[13px] font-bold text-white">
                    {t.initials}
                    {unread && (
                      <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#B42318]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] font-bold text-[#102D24]">{t.name}</p>
                      {lastMsg && (
                        <span className="shrink-0 text-[10px] font-semibold text-[#52665D]">
                          {lastMsg.time}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[12px] font-medium text-[#52665D]">
                      {lastMsg ? `${lastMsg.senderRole === 'volunteer' ? 'You: ' : ''}${lastMsg.text}` : t.sub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <div className="flex flex-1 min-h-0 flex-col md:col-span-8">
          <div className="md:hidden">
            <TopBar title={contact.header} />
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#DDE8DF] px-5 pb-4 pt-1 md:py-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[15px] font-bold text-white">
                {contact.initials}
              </div>
              <div>
                <p className="text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
                  {contact.name}
                </p>
                <p className="text-[13px] font-medium text-[#52665D]">{contact.sub}</p>
              </div>
            </div>
            {!isLia && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#E3F5CE] px-3 py-1 text-[11px] font-bold text-[#00543B]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00543B]" />
                Live thread
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <p className="mb-5 text-center text-[12px] font-semibold text-[#52665D]">
              {contact.meta}
            </p>

            <div className="flex flex-col gap-3">
              {threadMessages.map((msg) => {
                const isMe = msg.senderRole === 'volunteer';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className={`max-w-[82%] rounded-[18px] px-4 py-3 md:max-w-[70%] ${
                      isMe
                        ? 'self-end bg-[#00543B] text-white'
                        : 'self-start bg-[#E3F5CE] text-[#102D24]'
                    }`}
                  >
                    <p className="whitespace-pre-line text-[14px] font-medium leading-snug">
                      {msg.text}
                    </p>
                    <p
                      className={`mt-1 text-right text-[11px] ${
                        isMe ? 'text-[#E3F5CE]' : 'text-[#52665D]'
                      }`}
                    >
                      {isMe ? `You · ${msg.time}` : `${msg.senderName} · ${msg.time}`}
                    </p>
                  </motion.div>
                );
              })}
              <div ref={endRef} />
            </div>
          </div>

          <div className="border-t border-[#DDE8DF] bg-white px-5 pb-5 pt-3 safe-pb">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/volunteer/split-shift')}
                className="inline-flex h-[36px] items-center rounded-full bg-[#E3F5CE] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
              >
                Split shift
              </button>
              <button
                type="button"
                onClick={() => navigate('/volunteer/swap-shift')}
                className="inline-flex h-[36px] items-center rounded-full bg-[#F3F8F0] border border-[#DDE8DF] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
              >
                Swap shift
              </button>
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2.5">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={isLia ? 'Write to Lia…' : `Message ${coordShort}…`}
                className="h-[50px] flex-1 rounded-full border border-[#CDDCCF] bg-white px-4 text-[14px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.9 }}
                aria-label="Send message"
                className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#00543B] text-white cursor-pointer"
              >
                <Icon name="send" size={20} />
              </motion.button>
            </form>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};
