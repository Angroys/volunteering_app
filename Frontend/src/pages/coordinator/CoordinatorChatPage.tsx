import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Icon } from '../../components/ui/Icon';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';

export const CoordinatorChatPage: React.FC = () => {
  const { thread = 'nina' } = useParams();
  const navigate = useNavigate();
  const { volunteers, messages, sendMessage } = useApp();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const volunteer = volunteers.find((v) => v.id === thread);
  const contactName = volunteer?.shortName ?? 'Nina P.';
  const contactInitials = volunteer
    ? volunteer.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'NP';
  const contactRole = volunteer?.role ?? 'Logistics';

  const threadMessages = messages[thread] ?? [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendMessage(thread, text.trim());
    setText('');
  };

  const conversationItems = volunteers.map((v) => ({
    id: v.id,
    name: v.shortName,
    initials: v.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
    role: v.role,
    lastText: (messages[v.id] ?? []).slice(-1)[0]?.text ?? `${v.status} · ${v.role}`,
    unread: v.id === 'nina',
  }));

  return (
    <PageTransition className="flex h-[100dvh] flex-col md:p-6">
      <div className="flex flex-1 min-h-0 flex-col md:mx-auto md:w-full md:max-w-[1020px] md:grid md:grid-cols-12 md:overflow-hidden md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:shadow-[0_18px_50px_-24px_rgba(16,45,36,0.1)]">
        {/* Desktop Volunteers Conversation Sidebar */}
        <aside className="hidden md:flex md:col-span-4 md:flex-col border-r border-[#DDE8DF] bg-[#F3F8F0]/55 p-5 min-h-0">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] leading-none text-[#102D24]">
              MESSAGES
            </h2>
            <span className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B]">
              {volunteers.length} team
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto no-scrollbar">
            {conversationItems.map((item) => {
              const active = item.id === thread;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/coordinator/chat/${item.id}`)}
                  className={`flex items-center gap-3 rounded-[18px] p-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-white border border-[#DDE8DF] shadow-xs' : 'hover:bg-white/60'
                  }`}
                >
                  <div className="relative flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[12px] font-bold text-white">
                    {item.initials}
                    {item.unread && !active && (
                      <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#F3F8F0] bg-[#00543B]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-[#102D24]">{item.name}</p>
                    <p className="truncate text-[12px] font-medium text-[#52665D]">
                      {item.lastText}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Chat Pane */}
        <div className="flex flex-1 min-h-0 flex-col md:col-span-8">
          <div className="md:hidden">
            <TopBar title="Volunteer" />
          </div>

          <div className="flex items-center gap-3.5 border-b border-[#DDE8DF] px-5 pb-4 pt-1 md:py-4">
            <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[15px] font-bold text-white">
              {contactInitials}
            </div>
            <div>
              <p className="text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
                {contactName}
              </p>
              <p className="text-[13px] font-medium text-[#52665D]">
                Volunteer  ·  {contactRole}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <p className="mb-5 text-center text-[12px] font-semibold text-[#52665D]">
              Sat, 19 Dec  ·  {contactRole}
            </p>

            <div className="flex flex-col gap-3">
              {threadMessages.length === 0 ? (
                <p className="py-8 text-center text-[13px] font-medium text-[#52665D]">
                  Start a conversation with {contactName}.
                </p>
              ) : (
                threadMessages.map((msg) => {
                  const isMe = msg.sender === 'me';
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
                        {isMe ? `You · ${msg.time}` : `${contactName} · ${msg.time}`}
                      </p>
                    </motion.div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>
          </div>

          <div className="border-t border-[#DDE8DF] bg-white px-5 pb-5 pt-3 safe-pb">
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/coordinator/team')}
                className="inline-flex h-[36px] items-center rounded-full bg-[#E3F5CE] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
              >
                View team
              </button>
              <button
                type="button"
                onClick={() => navigate('/coordinator/replacement')}
                className="inline-flex h-[36px] items-center rounded-full bg-[#E3F5CE] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
              >
                Find replacement
              </button>
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2.5">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message…"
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
