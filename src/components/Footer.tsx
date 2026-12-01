import React from 'react';
import { useApp } from '../context/AppContext';
import { NAV_ORDER } from '../i18n/translations';
import { StreamFlixLogo } from './StreamFlixLogo';

export const Footer: React.FC = () => {
  const {
    settings,
    navigate,
    t,
    isAdminLoggedIn,
    dismissGoogleWelcome,
    setAuthFromAdminTab,
    setAuthModalInitialMode,
    setShowAuthModal,
  } = useApp();

  const openAdminAccess = () => {
    if (isAdminLoggedIn) {
      navigate('admin');
      return;
    }
    dismissGoogleWelcome();
    setAuthFromAdminTab(true);
    setAuthModalInitialMode('login');
    setShowAuthModal(true);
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
    <footer className="mt-16 border-t border-[var(--sf-border)] bg-[var(--sf-surface)]/50 pb-24 md:pb-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <StreamFlixLogo />
            <p className="text-xs text-[var(--sf-text-muted)] max-w-sm leading-relaxed">
              Streaming &amp; offline VJ cinema in French and English across mobile, tablet, desktop, and TV.
            </p>
            <p className="text-xs font-semibold text-[var(--sf-text)]">
              {t('developedBy')}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[var(--sf-text)]">{t('quickLinks')}</h3>
            <div className="grid grid-cols-2 gap-1.5 text-xs text-[var(--sf-text-muted)]">
              {NAV_ORDER.map((navId) => (
                <button
                  key={navId}
                  type="button"
                  onClick={() => navigate(navId)}
                  className="text-left hover:text-[var(--sf-text)] py-0.5 truncate"
                >
                  {t(`nav_${navId}`)}
                </button>
              ))}
              <button
                type="button"
                onClick={openAdminAccess}
                className="text-left hover:text-[var(--sf-text)] py-0.5 truncate font-semibold text-[#E50914]"
              >
                {t('nav_admin')}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[var(--sf-text)]">Connect &amp; Support</h3>
            <div className="grid grid-cols-2 gap-2 text-xs text-[var(--sf-text-muted)]">
              <a href={tiktokUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                TikTok: {settings.supportTiktok}
              </a>
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                WhatsApp: {settings.supportWhatsapp}
              </a>
              <a href={instaUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Instagram: {settings.supportInstagram}
              </a>
              <a href={`mailto:${settings.supportEmail}`} className="hover:text-white truncate">
                {settings.supportEmail}
              </a>
              <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Telegram
              </a>
              <a href={facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Facebook: {settings.supportFacebook}
              </a>
              <a href={twitterUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Twitter / X
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--sf-border)] pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--sf-text-muted)]">
          <span>© 2026 StreamFlix. All rights reserved.</span>
          <span className="font-medium text-[var(--sf-text)]">{t('developedBy')}</span>
        </div>
      </div>
    </footer>
  );
};
