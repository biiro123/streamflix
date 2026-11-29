import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthModal } from './components/AuthModal';
import { Footer } from './components/Footer';
import { LiveChatWidget } from './components/LiveChatWidget';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/PWAInstallButton';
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

      <TitleDetailModal />
      <VideoPlayerModal />
      <AuthModal />
      <SubscriptionModal />
      <LiveChatWidget />
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 max-w-sm rounded-xl border border-[#E50914]/50 bg-[#1A1A1A] px-4 py-3 text-xs sm:text-sm font-medium text-white shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <StreamFlixShell />
    </AppProvider>
  );
}
