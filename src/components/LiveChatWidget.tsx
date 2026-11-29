import React, { useEffect, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage } from '../types';

export const LiveChatWidget: React.FC = () => {
  const { user, t } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');

  const fetchMessages = async () => {
    try {
      const res = await fetch('/api/chat?sessionId=public-support');
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    fetchMessages();
    const id = setInterval(fetchMessages, 4000);
    return () => clearInterval(id);
  }, [open]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'public-support',
        text,
        senderName: user?.fullName || 'Visitor',
        senderEmail: user?.email,
      }),
    });
    if (res.ok) {
      setText('');
      await fetchMessages();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-20 md:bottom-6 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#E50914] hover:bg-[#f41824] px-4 py-3 text-xs font-semibold text-white shadow-xl transition-transform active:scale-95 min-h-[44px]"
        aria-label={t('liveChatTitle')}
      >
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">Live Chat</span>
      </button>

      {open && (
        <div className="fixed bottom-32 md:bottom-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text)] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-[#E50914] text-white">
            <span className="font-display text-sm font-bold">{t('liveChatTitle')}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-black/20"
              aria-label="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-64 overflow-y-auto p-3 space-y-2 bg-[var(--sf-bg)]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.senderRole === 'admin' ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                    m.senderRole === 'admin'
                      ? 'bg-[var(--sf-surface)] border border-[var(--sf-border)]'
                      : 'bg-[#E50914] text-white'
                  }`}
                >
                  <div className="font-semibold opacity-75 mb-0.5">{m.senderName}</div>
                  <div>{m.text}</div>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={send} className="p-2.5 border-t border-[var(--sf-border)] flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('liveChatPlaceholder')}
              className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#E50914] px-3 py-2 text-white min-w-[40px] flex items-center justify-center"
              aria-label={t('send')}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
