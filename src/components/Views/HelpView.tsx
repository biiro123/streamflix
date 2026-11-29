import React, { useEffect, useState } from 'react';
import {
  Clock,
  ExternalLink,
  HelpCircle,
  Mail,
  MessageCircle,
  Send,
  Server,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ChatMessage } from '../../types';
import { PagePager } from '../PagePager';
import { PWAInstallButton } from '../PWAInstallButton';

export const HelpView: React.FC = () => {
  const { settings, user, t } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [senderName, setSenderName] = useState(user?.fullName || '');

  const loadChat = async () => {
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
    loadChat();
    const timer = setInterval(loadChat, 5000);
    return () => clearInterval(timer);
  }, []);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'public-support',
        text: chatText,
        senderName: senderName || user?.fullName || 'Customer',
        senderEmail: user?.email,
      }),
    });
    if (res.ok) {
      setChatText('');
      await loadChat();
    }
  };

  const whatsappUrl = `https://wa.me/256${settings.supportWhatsapp.replace(/^0/, '')}`;
  const tiktokUrl = `https://www.tiktok.com/${settings.supportTiktok.startsWith('@') ? settings.supportTiktok : '@' + settings.supportTiktok}`;
  const instaUrl = `https://www.instagram.com/${settings.supportInstagram}`;
  const telegramUrl = `https://t.me/${settings.supportTelegram}`;
  const fbRaw = settings.supportFacebook.trim();
  const facebookUrl =
    fbRaw.startsWith('http://') || fbRaw.startsWith('https://')
      ? fbRaw
      : /\s/.test(fbRaw)
      ? `https://www.facebook.com/search/top/?q=${encodeURIComponent(fbRaw)}`
      : `https://www.facebook.com/${encodeURIComponent(fbRaw)}`;
  const twitterUrl = `https://x.com/${settings.supportTwitter.replace(/^@/, '')}`;

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2.5">
        <HelpCircle className="w-5 h-5 text-[#E50914]" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_help')}</h1>
      </div>

      {/* Support Hours & Direct Contact Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold">Customer Support &amp; Direct Links</h2>
              <p className="text-xs sm:text-sm text-[var(--sf-text)]">{t('helpSupportHours')}</p>
              <p className="text-xs text-[#F59E0B]">{t('helpAccountReminder')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <a
              href={`mailto:${settings.supportEmail}`}
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-3.5 py-3 text-xs font-semibold"
            >
              <span className="flex items-center gap-2 truncate">
                <Mail className="w-4 h-4 text-[#E50914] shrink-0" />
                <span className="truncate">{settings.supportEmail}</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#22C55E] px-3.5 py-3 text-xs font-semibold"
            >
              <span className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#22C55E] shrink-0" />
                <span>WhatsApp: {settings.supportWhatsapp}</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3.5 py-3 text-xs font-semibold"
            >
              <span>Telegram: @{settings.supportTelegram}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3.5 py-3 text-xs font-semibold"
            >
              <span>Facebook: {settings.supportFacebook}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3.5 py-3 text-xs font-semibold"
            >
              <span>TikTok: {settings.supportTiktok}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={instaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3.5 py-3 text-xs font-semibold"
            >
              <span>Instagram: @{settings.supportInstagram}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>

            <a
              href={twitterUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3.5 py-3 text-xs font-semibold sm:col-span-2"
            >
              <span>Twitter / X: {settings.supportTwitter}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>
          </div>
        </div>

        {/* Live Online Support Chat */}
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold mb-3">{t('liveChatTitle')}</h2>
            <div className="h-56 overflow-y-auto space-y-2.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.senderRole === 'admin' ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                      m.senderRole === 'admin'
                        ? 'bg-[var(--sf-surface-elevated)] text-[var(--sf-text)]'
                        : 'bg-[#E50914] text-white'
                    }`}
                  >
                    <div className="font-semibold opacity-80 mb-0.5">{m.senderName}</div>
                    <div>{m.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={sendMessage} className="mt-3 space-y-2">
            {!user && (
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your Name / Email (optional)"
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
              />
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={t('liveChatPlaceholder')}
                className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-4 py-2.5 text-xs font-semibold text-white min-h-[42px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('send')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* How to Subscribe via Mobile Money & Upgrade Rules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#F59E0B]" />
            <span>{t('howToSubscribeTitle')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--sf-text-muted)] leading-relaxed">
            {t('howToSubscribeBody')}
          </p>
          <div className="text-xs text-[var(--sf-text)] bg-[var(--sf-bg)] rounded-lg border border-[var(--sf-border)] p-3 space-y-1">
            <div>
              MTN MoMo: <strong className="font-mono-num">{settings.mtnMomoNumber}</strong> ({settings.mtnAccountName})
            </div>
            <div>
              Airtel Money: <strong className="font-mono-num">{settings.airtelMoneyNumber}</strong> ({settings.airtelAccountName})
            </div>
          </div>
          <div className="pt-1">
            <PWAInstallButton installLabel={t('installApp')} openLabel={t('openApp')} />
          </div>
        </div>

        {/* Production Online Launch Checklist */}
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Server className="w-5 h-5 text-[#E50914]" />
            <span>{t('goingOnlineTitle')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--sf-text-muted)] leading-relaxed">
            {t('goingOnlineDesc')}
          </p>
          <ul className="text-xs text-[var(--sf-text-muted)] space-y-1.5 list-disc pl-4">
            <li><strong className="text-[var(--sf-text)]">Database:</strong> Supabase Pro (PostgreSQL) with daily backups &amp; RLS</li>
            <li><strong className="text-[var(--sf-text)]">Video CDN &amp; DRM:</strong> Bunny Stream + MediaCage Enterprise DRM (360p–1080p)</li>
            <li><strong className="text-[var(--sf-text)]">Live Payments:</strong> Flutterwave &amp; PawaPay merchant keys for Uganda &amp; Benin</li>
            <li><strong className="text-[var(--sf-text)]">Custom Domain &amp; Mobile:</strong> HTTPS domain + installable PWA (ready now) and React Native iOS/Android builds</li>
          </ul>
        </div>
      </div>

      <PagePager current="help" />
    </div>
  );
};
