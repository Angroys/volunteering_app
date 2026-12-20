import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Icon } from '../../components/ui/Icon';
import { Empty } from '../../components/ui/Empty';
import { PageTransition } from '../../components/ui/Overlays';
import { api } from '../../lib/api';
import { initials } from '../../lib/format';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

/** Who a volunteer can write to: the coordinators of their shifts, and friends. */
export const useContacts = () => {
  const { myShifts, me, friends } = useApp();
  const byId = new Map<string, { id: string; name: string; sub: string }>();
  for (const { shift } of myShifts) {
    if (shift.coordinatorId && shift.coordinatorId !== me.id) {
      byId.set(shift.coordinatorId, { id: shift.coordinatorId, name: shift.coordinator, sub: tr('Coordinator · {0}', shift.role) });
    }
  }
  for (const f of friends) if (!byId.has(f.id)) byId.set(f.id, { id: f.id, name: f.name, sub: tr('Friend') });
  return [...byId.values()];
};

export const ChatPage: React.FC = () => {
  const { thread } = useParams();
  const navigate = useNavigate();
  const { messages, act } = useApp();
  const threads = useContacts();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  // Stays on one person: a reload that drops them must not put someone else here.
  const first = useRef<string>(undefined);
  const openId = thread || (first.current ??= threads[0]?.id);
  const contact = threads.find((t) => t.id === openId);
  const threadMessages = contact ? messages[contact.id] ?? [] : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !contact) return;
    setText('');
    if (!(await act(() => api('/me/messages', { body: { to: contact.id, body } })))) setText(body);
  };

  if (!contact) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={tr('Messages')} onBack={() => navigate('/volunteer/my-events')} />
        <main className="px-5 md:mx-auto md:w-full md:max-w-[680px]">
          <Empty icon="chat_bubble" title={openId ? tr('This chat is closed') : tr('Nobody to message yet')}>
            {openId
              ? tr('You can write to your friends and to the coordinators of your shifts.')
              : tr('Once your shift has a coordinator, you can write to them here.')}
          </Empty>
        </main>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="flex h-[100dvh] flex-col md:p-6 md:h-[100dvh]">
      <div className="flex flex-1 flex-col min-h-0 md:mx-auto md:w-full md:max-w-[980px] md:grid md:grid-cols-12 md:overflow-hidden md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:shadow-[0_18px_50px_-24px_rgba(16,45,36,0.1)]">
        {/* Desktop Conversation List */}
        <aside className="hidden md:flex md:col-span-4 md:flex-col border-r border-[#DDE8DF] bg-[#F3F8F0]/55 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] leading-none text-[#102D24]">
              {tr('MESSAGES')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/volunteer/notifications')}
              className="-my-2.5 py-2.5 text-[12px] font-bold text-[#00543B] cursor-pointer"
            >
              {tr('Inbox')}
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {threads.map((t) => {
              const active = contact.id === t.id;
              const lastMsg = (messages[t.id] ?? []).slice(-1)[0];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(`/volunteer/chat/${t.id}`)}
                  className={`flex items-center gap-3 rounded-[18px] p-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-white border border-[#DDE8DF] shadow-xs' : 'hover:bg-white/60'
                  }`}
                >
                  <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[13px] font-bold text-white">
                    {initials(t.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-[#102D24]">{t.name}</p>
                    <p className="truncate text-[12px] font-medium text-[#52665D]">
                      {lastMsg?.text ?? t.sub}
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
            <TopBar title={tr('Messages')} />
          </div>

          <div className="flex items-center gap-3.5 border-b border-[#DDE8DF] px-5 pb-4 pt-1 md:py-4">
            <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[15px] font-bold text-white">
              {initials(contact.name)}
            </div>
            <div>
              <p className="text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
                {contact.name}
              </p>
              <p className="text-[13px] font-medium text-[#52665D]">{contact.sub}</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <p className="mb-5 text-center text-[12px] font-semibold text-[#52665D]">
              {contact.sub}
            </p>

            <div className="flex flex-col gap-3">
              {threadMessages.map((msg) => {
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
                      {isMe ? tr('You · {0}', msg.time) : `${contact.name} · ${msg.time}`}
                    </p>
                  </motion.div>
                );
              })}
              <div ref={endRef} />
            </div>
          </div>

          <div className="border-t border-[#DDE8DF] bg-white px-5 pb-5 pt-3 safe-pb">
            <button
              type="button"
              onClick={() => navigate('/volunteer/my-events')}
              className="mb-3 inline-flex h-10 items-center rounded-full bg-[#E3F5CE] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
            >
              {tr('Open my events')}
            </button>

            <form onSubmit={handleSend} className="flex items-center gap-2.5">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={tr('Write a message…')}
                className="h-[50px] flex-1 rounded-full border border-[#CDDCCF] bg-white px-4 text-[14px] font-medium text-[#102D24] outline-none focus:border-2 focus:border-[#00543B]"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.9 }}
                aria-label={tr('Send message')}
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
