import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ShareModal: React.FC = () => {
  const { shareTarget, setShareTarget, lang, t, showToast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!shareTarget) return null;

  const displayTitle = lang === 'fr' && shareTarget.titleFr ? shareTarget.titleFr : shareTarget.title;
  const shareUrl = `${window.location.origin}/?title=${encodeURIComponent(shareTarget.id)}`;
  const shareMessage =
    lang === 'fr'
      ? `Regardez "${displayTitle}" (${shareTarget.vjName} · ${shareTarget.year}) sur StreamFlix :`
      : `Watch "${displayTitle}" (${shareTarget.vjName} · ${shareTarget.year}) on StreamFlix:`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(t('linkCopied'));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast(shareUrl);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${displayTitle} · StreamFlix`,
          text: shareMessage,
          url: shareUrl,
        });
      } catch {
        // user cancelled native share
      }
    } else {
      handleCopy();
    }
  };

  const socialTargets = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${shareUrl}`)}`,
      color: 'border-[#25D366]/40 hover:border-[#25D366] text-[#25D366]',
    },
    {
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareMessage)}`,
      color: 'border-[#0088cc]/40 hover:border-[#0088cc] text-[#38BDF8]',
    },
    {
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      color: 'border-[#1877F2]/40 hover:border-[#1877F2] text-[#60A5FA]',
    },
    {
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}&url=${encodeURIComponent(shareUrl)}`,
      color: 'border-white/20 hover:border-white/50 text-white',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-[var(--sf-text)] shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#E50914]" />
            <h2 className="font-display text-lg font-bold">{t('shareMovie')}</h2>
          </div>
          <button
            type="button"
            onClick={() => setShareTarget(null)}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3">
          <img
            src={shareTarget.posterUrl}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            className="w-12 h-16 rounded-lg object-cover shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm truncate">{displayTitle}</div>
            <div className="text-xs text-[var(--sf-text-muted)]">
              {shareTarget.vjName} · {shareTarget.year} · {shareTarget.isFree ? t('freeBadge') : t('paidBadge')}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-[var(--sf-text-muted)]">
            {lang === 'fr' ? 'Lien direct du film' : 'Direct Movie Link'}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-mono-num"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-2 text-xs font-semibold text-white shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? (lang === 'fr' ? 'Copié' : 'Copied') : t('copyLink')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {socialTargets.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center justify-between rounded-xl border bg-[var(--sf-bg)] px-3.5 py-2.5 text-xs font-semibold transition-colors ${s.color}`}
            >
              <span>{s.label}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          ))}
        </div>

        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] py-2.5 text-xs font-semibold"
          >
            <Share2 className="w-4 h-4 text-[#E50914]" />
            <span>{lang === 'fr' ? 'Partager via appareil' : 'Share via Device Sheet'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
