import React from 'react';
import { Shield, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthModal, GoogleBadgeIcon } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LiveChatWidget } from './components/LiveChatWidget';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ShareModal } from './components/ShareModal';
import { StreamFlixLogo } from './components/StreamFlixLogo';
import { SubscriptionModal } from './components/SubscriptionModal';
import { TitleDetailModal } from './components/TitleDetailModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AdminDashboardView } from './components/Views/AdminDashboardView';
import {
  CategoriesVJsView,
  ExploreView,
  MoviesView,
  SeriesView,
  SimpleCatalogListView,
} from './components/Views/CatalogViews';
import { HelpView } from './components/Views/HelpView';
import { HomeView } from './components/Views/HomeView';
import {
  AccountView,
  MovieRequestsView,
  NotificationsView,
  WatchHistoryView,
  WatchlistView,
} from './components/Views/UserLibraryViews';

const GoogleWelcomeEntry: React.FC = () => {
  const {
    user,
    adminToken,
    showGoogleWelcome,
    dismissGoogleWelcome,
    loginWithGoogle,
    googleLoading,
    setShowAuthModal,
    setAuthModalInitialMode,
    navigate,
    t,
    lang,
  } = useApp();

  if (user || adminToken || !showGoogleWelcome) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-[var(--sf-text)] shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <StreamFlixLogo />
          <button
            type="button"
            onClick={dismissGoogleWelcome}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold">{t('openWithGoogleTitle')}</h2>
          <p className="text-xs sm:text-sm text-[var(--sf-text-muted)] leading-relaxed">
            {t('openWithGoogleDesc')}
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={googleLoading}
            onClick={() => loginWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white hover:bg-white/90 text-[#111111] py-3 px-4 text-sm font-bold shadow-lg transition-colors min-h-[46px]"
          >
            <GoogleBadgeIcon className="w-5 h-5" />
            <span>{googleLoading ? '...' : t('continueWithGoogle')}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                dismissGoogleWelcome();
                setAuthModalInitialMode('login');
                setShowAuthModal(true);
              }}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] py-2.5 text-xs font-semibold min-h-[42px]"
            >
              {lang === 'fr' ? 'Connexion Email' : 'Sign In with Email'}
            </button>
            <button
              type="button"
              onClick={() => {
                dismissGoogleWelcome();
                navigate('free');
              }}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#22C55E] py-2.5 text-xs font-semibold min-h-[42px]"
            >
              {t('nav_free')}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--sf-border)] flex items-center justify-between text-xs text-[var(--sf-text-muted)]">
          <button
            type="button"
            onClick={() => {
              dismissGoogleWelcome();
              setAuthModalInitialMode('pair');
              setShowAuthModal(true);
            }}
            className="hover:text-white underline"
          >
            {lang === 'fr' ? 'Lier via Code QR' : 'Link Device via QR Code'}
          </button>
          <button
            type="button"
            onClick={() => {
              dismissGoogleWelcome();
              navigate('admin');
            }}
            className="inline-flex items-center gap-1 hover:text-[#E50914]"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{t('nav_admin')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const StreamFlixShell: React.FC = () => {
  const { page, toast } = useApp();

  const renderPage = () => {
    switch (page) {
      case 'home':
        return <HomeView />;
      case 'explore':
        return <ExploreView />;
      case 'movies':
        return <MoviesView />;
      case 'series':
        return <SeriesView />;
      case 'categories':
        return <CategoriesVJsView />;
      case 'latest':
        return <SimpleCatalogListView mode="latest" />;
      case 'free':
        return <SimpleCatalogListView mode="free" />;
      case 'search':
        return <SimpleCatalogListView mode="search" />;
      case 'watchlist':
        return <WatchlistView />;
      case 'history':
        return <WatchHistoryView />;
      case 'requests':
        return <MovieRequestsView />;
      case 'notifications':
        return <NotificationsView />;
      case 'help':
        return <HelpView />;
      case 'account':
        return <AccountView />;
      case 'admin':
        return <AdminDashboardView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--sf-bg)] text-[var(--sf-text)] transition-colors duration-200">
      <Navbar />

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {renderPage()}
      </main>

      <Footer />

      <GoogleWelcomeEntry />
      <TitleDetailModal />
      <VideoPlayerModal />
      <ShareModal />
      <AuthModal />
      <SubscriptionModal />
      <LiveChatWidget />
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-[70] max-w-sm rounded-xl border border-[#E50914]/50 bg-[#1A1A1A] px-4 py-3 text-xs sm:text-sm font-medium text-white shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <StreamFlixShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
