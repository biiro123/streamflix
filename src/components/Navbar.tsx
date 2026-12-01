import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  Clock,
  Compass,
  Film,
  Flame,
  Gift,
  HelpCircle,
  Home,
  LayoutGrid,
  Menu,
  MessageSquarePlus,
  Search,
  Shield,
  Tv,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NAV_ORDER } from '../i18n/translations';
import type { NavPage } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { StreamFlixLogo } from './StreamFlixLogo';

const NAV_ICONS: Record<NavPage, React.ReactNode> = {
  home: <Home className="w-4 h-4" />,
  explore: <Compass className="w-4 h-4" />,
  movies: <Film className="w-4 h-4" />,
  series: <Tv className="w-4 h-4" />,
  categories: <LayoutGrid className="w-4 h-4" />,
  latest: <Flame className="w-4 h-4" />,
  free: <Gift className="w-4 h-4" />,
  watchlist: <Bookmark className="w-4 h-4" />,
  history: <Clock className="w-4 h-4" />,
  requests: <MessageSquarePlus className="w-4 h-4" />,
  notifications: <Bell className="w-4 h-4" />,
  help: <HelpCircle className="w-4 h-4" />,
  account: <User className="w-4 h-4" />,
  search: <Search className="w-4 h-4" />,
  admin: <Shield className="w-4 h-4" />,
};

export const Navbar: React.FC = () => {
  const {
    lang,
    setLang,
    t,
    page,
    navigate,
    user,
    notifications,
    setShowAuthModal,
    setAuthModalInitialMode,
    setAuthFromAdminTab,
    dismissGoogleWelcome,
    hasActiveSubscription,
    isAdminLoggedIn,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const openAdminQuickAccess = () => {
    setMobileMenuOpen(false);
    if (isAdminLoggedIn) {
      navigate('admin');
      return;
    }
    dismissGoogleWelcome();
    setAuthFromAdminTab(true);
    setAuthModalInitialMode('login');
    setShowAuthModal(true);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const topLinks: NavPage[] = ['home', 'explore', 'movies', 'series', 'free'];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--sf-border)] bg-[var(--sf-bg)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 h-16">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center focus-visible:outline-2 focus-visible:outline-[#E50914] rounded-md"
            aria-label="StreamFlix Home"
          >
            <StreamFlixLogo />
          </button>

          {/* Zone 2: 5 concise single-line text nav links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {topLinks.map((navId) => {
              const active = page === navId;
              return (
                <button
                  key={navId}
                  type="button"
                  onClick={() => navigate(navId)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[var(--sf-text)] font-semibold'
                      : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
                  }`}
                >
                  {t(`nav_${navId}`)}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#E50914] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language + Admin right next to Language + Install + Search + Notifications + Account */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Language Switcher */}
            <div className="inline-flex items-center rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'en'
                    ? 'bg-[#E50914] text-white'
                    : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'fr'
                    ? 'bg-[#E50914] text-white'
                    : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
                }`}
              >
                FR
              </button>
            </div>

            {/* Admin Console tab: hidden until automatically detected during Login / Sign Up */}
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  page === 'admin'
                    ? 'border-[#E50914] bg-[#E50914] text-white'
                    : 'border-[#22C55E]/60 bg-[#22C55E]/15 text-white'
                }`}
                title={t('adminFreeAccess')}
              >
                <Shield className={`w-3.5 h-3.5 ${page !== 'admin' ? 'text-[#22C55E]' : ''}`} />
                <span>{t('nav_admin')}</span>
                <span className="hidden xl:inline text-[10px] font-bold text-[#22C55E]">· FREE</span>
              </button>
            )}

            <div className="hidden sm:block">
              <PWAInstallButton
                installLabel={t('installApp')}
                openLabel={t('openApp')}
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => navigate('search')}
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                page === 'search'
                  ? 'bg-white/15 text-[#E50914]'
                  : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-white/5'
              }`}
              aria-label={t('nav_search')}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              className={`relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                page === 'notifications'
                  ? 'bg-white/15 text-[#E50914]'
                  : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-white/5'
              }`}
              aria-label={t('nav_notifications')}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => navigate('account')}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[96px] truncate">{user.fullName}</span>
                {hasActiveSubscription && <span className="text-[10px] opacity-90">· PRO</span>}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthFromAdminTab(false);
                  setAuthModalInitialMode('login');
                  setShowAuthModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                {t('signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Non-sticky Quick Links Ribbon on every page (like Lugawatch) */}
      <div className="border-b border-[var(--sf-border)] bg-[var(--sf-surface)]/60">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-xs font-semibold text-[var(--sf-text-muted)] whitespace-nowrap shrink-0 pr-1">
            {t('quickLinks')}:
          </span>
          {NAV_ORDER.map((navId) => {
            const active = page === navId;
            return (
              <button
                key={navId}
                type="button"
                onClick={() => navigate(navId)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#E50914] text-white'
                    : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-white/5'
                }`}
              >
                {NAV_ICONS[navId]}
                <span>{t(`nav_${navId}`)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={openAdminQuickAccess}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              page === 'admin'
                ? 'bg-[#E50914] text-white'
                : 'text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:bg-white/5'
            }`}
          >
            {NAV_ICONS.admin}
            <span>{t('nav_admin')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Fixed Bottom Navigation (Thumb Zone, <= 15% viewport cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--sf-border)] bg-[var(--sf-bg)]/95 backdrop-blur-md"
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {(['home', 'explore', 'series', 'account'] as NavPage[]).map((navId) => {
            const active = page === navId;
            return (
              <button
                key={navId}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(navId);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-1 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#E50914]' : 'text-[var(--sf-text-muted)]'
                }`}
              >
                {NAV_ICONS[navId]}
                <span className="truncate max-w-[64px]">{t(`nav_${navId}`)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-1 text-[10px] font-medium transition-colors ${
              mobileMenuOpen ? 'text-[#E50914]' : 'text-[var(--sf-text-muted)]'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col justify-end">
          <div className="rounded-t-2xl border-t border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 pb-8 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--sf-border)]">
              <StreamFlixLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 mb-4">
              <PWAInstallButton installLabel={t('installApp')} openLabel={t('openApp')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ORDER.map((navId) => (
                <button
                  key={navId}
                  type="button"
                  onClick={() => {
                    navigate(navId);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-xs font-medium text-left min-h-[44px] ${
                    page === navId
                      ? 'border-[#E50914] bg-[#E50914]/15 text-[var(--sf-text)]'
                      : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                  }`}
                >
                  {NAV_ICONS[navId]}
                  <span className="truncate">{t(`nav_${navId}`)}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={openAdminQuickAccess}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-xs font-medium text-left min-h-[44px] ${
                  page === 'admin'
                    ? 'border-[#E50914] bg-[#E50914]/15 text-[var(--sf-text)]'
                    : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                }`}
              >
                {NAV_ICONS.admin}
                <span className="truncate">{t('nav_admin')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
