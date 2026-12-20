import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TopBar } from '../../components/ui/TopBar';
import { Icon } from '../../components/ui/Icon';
import { Empty } from '../../components/ui/Empty';
import { api } from '../../lib/api';
import { initials } from '../../lib/format';
import { PageTransition } from '../../components/ui/Overlays';
import { useApp } from '../../store/AppContext';
import { tr } from '../../i18n/tr';

export const CoordinatorChatPage: React.FC = () => {
  const { thread } = useParams();
  const navigate = useNavigate();
  const { myLed, roster, messages, me, act } = useApp();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  // One entry per person, even when they are on several of my shifts.
  const people = new Map<string, { id: string; name: string; role: string; status: string }>();
  for (const shift of myLed) {
    for (const m of roster) {
      if (m.shiftId === shift.id && m.id !== me.id) {
        people.set(m.id, { id: m.id, name: m.shortName, role: shift.role, status: m.status });
      }
    }
  }
  const contacts = [...people.values()];
  const contact = people.get(thread ?? '') ?? contacts[0];
  const threadMessages = contact ? messages[contact.id] ?? [] : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    if (!(await act(() => api('/me/messages', { body: { to: contact.id, body } })))) setText(body);
  };

  if (!contact) {
    return (
      <PageTransition className="flex flex-col pb-8">
        <TopBar title={tr('Messages')} onBack={() => navigate('/coordinator')} />
        <main className="px-5 md:mx-auto md:w-full md:max-w-[680px]">
          <Empty icon="chat_bubble" title={tr('Nobody to message yet')}>{tr('Volunteers on your shifts show up here.')}</Empty>
        </main>
      </PageTransition>
    );
  }
  const contactName = contact.name;

  const conversationItems = contacts.map((c) => ({
    ...c,
    initials: initials(c.name),
    lastText: messages[c.id]?.at(-1)?.text ?? `${tr(c.status)} · ${c.role}`,
  }));

  return (
    <PageTransition className="flex h-[100dvh] flex-col md:p-6">
      <div className="flex flex-1 min-h-0 flex-col md:mx-auto md:w-full md:max-w-[1020px] md:grid md:grid-cols-12 md:overflow-hidden md:rounded-[28px] md:border md:border-[#DDE8DF] md:bg-white md:shadow-[0_18px_50px_-24px_rgba(16,45,36,0.1)]">
        {/* Desktop Volunteers Conversation Sidebar */}
        <aside className="hidden md:flex md:col-span-4 md:flex-col border-r border-[#DDE8DF] bg-[#F3F8F0]/55 p-5 min-h-0">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] leading-none text-[#102D24]">
              {tr('MESSAGES')}
            </h2>
            <span className="rounded-full bg-[#E3F5CE] px-2.5 py-1 text-[11px] font-bold text-[#00543B]">
              {tr('{0} team', contacts.length)}
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto no-scrollbar">
            {conversationItems.map((item) => {
              const active = item.id === contact.id;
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
            <TopBar title={tr('Volunteer')} />
          </div>

          <div className="flex items-center gap-3.5 border-b border-[#DDE8DF] px-5 pb-4 pt-1 md:py-4">
            <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#102D24] text-[15px] font-bold text-white">
              {initials(contactName)}
            </div>
            <div>
              <p className="text-[19px] font-bold tracking-[-0.02em] text-[#102D24]">
                {contactName}
              </p>
              <p className="text-[13px] font-medium text-[#52665D]">
                {tr('Volunteer · {0}', contact.role)}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <p className="mb-5 text-center text-[12px] font-semibold text-[#52665D]">
              {contact.role}
            </p>

            <div className="flex flex-col gap-3">
              {threadMessages.length === 0 ? (
                <p className="py-8 text-center text-[13px] font-medium text-[#52665D]">
                  {tr('Start a conversation with {0}.', contactName)}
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
                        {isMe ? tr('You · {0}', msg.time) : `${contactName} · ${msg.time}`}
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
                {tr('View team')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/coordinator/replacement')}
                className="inline-flex h-[36px] items-center rounded-full bg-[#E3F5CE] px-4 text-[13px] font-bold text-[#102D24] cursor-pointer"
              >
                {tr('Find replacement')}
              </button>
            </div>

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
