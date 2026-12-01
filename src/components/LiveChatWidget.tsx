import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage } from '../types';

export const LiveChatWidget: React.FC = () => {
  const { user, userToken, lang, t } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const sessionKey = user ? `user-${user.id}` : 'public-support';

  const fetchMessages = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const res = await fetch(`/api/chat?sessionId=${encodeURIComponent(sessionKey)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch {
      // ignore
    }
  }, [sessionKey, userToken]);

  const markMessagesRead = useCallback(async () => {
    if (!userToken) return;
    try {
      await fetch('/api/chat/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ sessionId: sessionKey }),
      });
    } catch {
      // ignore
    }
  }, [sessionKey, userToken]);

  // Continuous background polling when signed in OR when widget is open so subscriber sees targeted Admin messages immediately
  useEffect(() => {
    if (!open && !userToken) return;
    fetchMessages();
    const id = setInterval(fetchMessages, 3000);
    return () => clearInterval(id);
  }, [open, userToken, fetchMessages]);

  useEffect(() => {
    if (open && userToken) {
      markMessagesRead();
    }
  }, [open, userToken, messages.length, markMessagesRead]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);

  const unreadAdminCount = useMemo(() => {
    if (!user) return 0;
    return messages.filter(
      (m) =>
        m.senderRole === 'admin' &&
        !m.read &&
        (m.sessionId === `user-${user.id}` || m.recipientUserId === user.id)
    ).length;
  }, [messages, user]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (userToken) headers.Authorization = `Bearer ${userToken}`;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sessionId: sessionKey,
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
        {unreadAdminCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#22C55E] text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadAdminCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed bottom-32 md:bottom-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text)] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-[#E50914] text-white">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
              <div>
                <div className="font-display text-sm font-bold leading-tight">{t('liveChatTitle')}</div>
                <div className="text-[10px] text-white/85">
                  {user
                    ? lang === 'fr'
                      ? `Direct · ${user.fullName}`
                      : `Direct Thread · ${user.fullName}`
                    : lang === 'fr'
                    ? 'Support en ligne actif'
                    : 'Live Support Active'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-black/20"
              aria-label="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div ref={listRef} className="h-64 overflow-y-auto p-3 space-y-2 bg-[var(--sf-bg)]">
            {messages.map((m) => {
              const isDirectAdmin =
                m.senderRole === 'admin' && user && (m.sessionId === `user-${user.id}` || m.recipientUserId === user.id);
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.senderRole === 'admin' ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                      m.senderRole === 'admin'
                        ? isDirectAdmin
                          ? 'bg-[var(--sf-surface)] border border-[#22C55E]/50'
                          : 'bg-[var(--sf-surface)] border border-[var(--sf-border)]'
                        : 'bg-[#E50914] text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-semibold opacity-80">{m.senderName}</span>
                      {isDirectAdmin && (
                        <span className="text-[9px] font-bold text-[#22C55E] uppercase">Direct</span>
                      )}
                    </div>
                    <div>{m.text}</div>
                  </div>
                </div>
              );
            })}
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
