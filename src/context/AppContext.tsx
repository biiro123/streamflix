import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NAV_ORDER, translations } from '../i18n/translations';
import type {
  ActiveStreamSession,
  AppSettings,
  DownloadLedgerEntry,
  Episode,
  Language,
  MovieRequest,
  NavPage,
  NotificationItem,
  TitleItem,
  UserProfile,
  WatchHistoryItem,
} from '../types';

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
  page: NavPage;
  navigate: (nextPage: NavPage) => void;
  goBack: () => void;
  goNext: () => void;
  canGoBack: boolean;
  titles: TitleItem[];
  settings: AppSettings;
  refreshCatalog: () => Promise<void>;
  user: UserProfile | null;
  userToken: string | null;
  watchlist: string[];
  history: WatchHistoryItem[];
  downloads: DownloadLedgerEntry[];
  activeStreams: ActiveStreamSession[];
  notifications: NotificationItem[];
  requests: MovieRequest[];
  adminToken: string | null;
  adminUsername: string | null;
  setAdminAuth: (token: string | null, username: string | null) => void;
  setCustomerAuth: (token: string | null, user: UserProfile | null) => void;
  refreshUserState: (overrideToken?: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshRequests: () => Promise<void>;
  logoutCustomer: () => void;
  hasActiveSubscription: boolean;
  selectedTitle: TitleItem | null;
  setSelectedTitle: (title: TitleItem | null) => void;
  playingContext: { title: TitleItem; episode?: Episode; seasonNumber?: number } | null;
  closePlayer: () => void;
  openWatch: (title: TitleItem, episode?: Episode, seasonNumber?: number) => void;
  triggerDownload: (title: TitleItem, seasonNumber?: number) => Promise<void>;
  toggleWatchlist: (titleId: string) => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (v: boolean) => void;
  authModalInitialMode: 'login' | 'register';
  setAuthModalInitialMode: (m: 'login' | 'register') => void;
  showSubModal: boolean;
  setShowSubModal: (v: boolean) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'streamflix-red',
  activeNotifications: true,
  mtnMomoNumber: '+256 778 612 875',
  mtnAccountName: 'Biiro Asadi / StreamFlix Media',
  airtelMoneyNumber: '+256 750 612 875',
  airtelAccountName: 'Biiro Asadi / StreamFlix Media',
  cardGatewayLabel: 'Visa / Mastercard (Flutterwave Checkout)',
  supportEmail: 'biiroasadi804@gmail.com',
  supportWhatsapp: '0778612875',
  supportTiktok: '@biiroasadi2',
  supportInstagram: 'asadibiiro',
  supportTelegram: 'StreamFlixOfficial',
  supportFacebook: 'Biiro Asadi',
  supportTwitter: '@StreamFlixHQ',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>('en');
  const [page, setPage] = useState<NavPage>('home');
  const [pageHistory, setPageHistory] = useState<NavPage[]>(['home']);
  const [titles, setTitles] = useState<TitleItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [userToken, setUserToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [history, setHistory] = useState<WatchHistoryItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadLedgerEntry[]>([]);
  const [activeStreams, setActiveStreams] = useState<ActiveStreamSession[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [requests, setRequests] = useState<MovieRequest[]>([]);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  const [selectedTitle, setSelectedTitle] = useState<TitleItem | null>(null);
  const [playingContext, setPlayingContext] = useState<{
    title: TitleItem;
    episode?: Episode;
    seasonNumber?: number;
  } | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'login' | 'register'>('login');
  const [showSubModal, setShowSubModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const t = useCallback(
    (key: string) => translations[lang][key] || translations.en[key] || key,
    [lang]
  );

  // Sync theme attribute on documentElement
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    if (settings.theme === 'light-studio') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [settings.theme]);

  const setLang = useCallback(
    async (next: Language) => {
      setLangState(next);
      if (userToken) {
        try {
          await fetch('/api/account/profile', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${userToken}`,
            },
            body: JSON.stringify({ language: next }),
          });
        } catch {
          // ignore transient error
        }
      }
    },
    [userToken]
  );

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog');
      if (res.ok) {
        const data = await res.json();
        setTitles(data.titles || []);
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const res = await fetch('/api/notifications', { headers });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
      }
    } catch {
      // ignore
    }
  }, [userToken]);

  const refreshRequests = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      else if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const res = await fetch('/api/requests', { headers });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch {
      // ignore
    }
  }, [userToken, adminToken]);

  const refreshUserState = useCallback(
    async (overrideToken?: string) => {
      const tok = overrideToken ?? userToken;
      if (!tok) return;
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setWatchlist(data.watchlist || []);
          setHistory(data.history || []);
          setDownloads(data.downloads || []);
          setActiveStreams(data.activeStreams || []);
        }
      } catch {
        // ignore
      }
    },
    [userToken]
  );

  useEffect(() => {
    refreshCatalog();
    refreshNotifications();
    refreshRequests();
  }, [refreshCatalog, refreshNotifications, refreshRequests]);

  useEffect(() => {
    if (userToken) {
      refreshUserState();
    }
  }, [userToken, refreshUserState]);

  const navigate = useCallback((nextPage: NavPage) => {
    setPage(nextPage);
    setPageHistory((prev) => [...prev.slice(-15), nextPage]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback(() => {
    if (pageHistory.length > 1) {
      const nextHist = pageHistory.slice(0, -1);
      setPageHistory(nextHist);
      setPage(nextHist[nextHist.length - 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const idx = NAV_ORDER.indexOf(page);
      const prev = NAV_ORDER[(idx - 1 + NAV_ORDER.length) % NAV_ORDER.length];
      navigate(prev);
    }
  }, [pageHistory, page, navigate]);

  const goNext = useCallback(() => {
    const idx = NAV_ORDER.indexOf(page);
    const next = idx >= 0 ? NAV_ORDER[(idx + 1) % NAV_ORDER.length] : 'home';
    navigate(next);
  }, [page, navigate]);

  const hasActiveSubscription = Boolean(
    user?.subscription &&
      (user.subscription.status === 'active' || user.subscription.status === 'cancelled') &&
      user.subscription.expiresAt &&
      new Date(user.subscription.expiresAt).getTime() > Date.now()
  );

  const openWatch = useCallback(
    (title: TitleItem, episode?: Episode, seasonNumber?: number) => {
      if (title.isFree || hasActiveSubscription) {
        setSelectedTitle(null);
        setPlayingContext({ title, episode, seasonNumber });
        return;
      }
      setSelectedTitle(null);
      if (!user) {
        setAuthModalInitialMode('register');
        setShowAuthModal(true);
        showToast(
          lang === 'fr'
            ? 'Créez un compte puis activez votre abonnement pour regarder ce titre.'
            : 'Please sign in or register, then activate your pass to watch this title.'
        );
      } else {
        setShowSubModal(true);
        showToast(
          lang === 'fr'
            ? 'Abonnement requis pour ce film. Veuillez activer un pass.'
            : 'Subscription required. Choose Mobile Money or Card to unlock.'
        );
      }
    },
    [hasActiveSubscription, user, lang, showToast]
  );

  const closePlayer = useCallback(() => {
    setPlayingContext(null);
    refreshUserState();
  }, [refreshUserState]);

  const triggerDownload = useCallback(
    async (title: TitleItem, seasonNumber?: number) => {
      if (!title.isFree && !userToken) {
        setAuthModalInitialMode('register');
        setShowAuthModal(true);
        showToast(lang === 'fr' ? 'Connectez-vous pour télécharger.' : 'Sign in first to download.');
        return;
      }
      if (!title.isFree && !hasActiveSubscription) {
        setShowSubModal(true);
        showToast(
          lang === 'fr'
            ? 'Un abonnement actif est requis pour le téléchargement direct.'
            : 'Active subscription required for direct offline downloads.'
        );
        return;
      }

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (userToken) headers.Authorization = `Bearer ${userToken}`;
        const res = await fetch('/api/downloads/reserve', {
          method: 'POST',
          headers,
          body: JSON.stringify({ titleId: title.id, seasonNumber }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Download failed');
          return;
        }
        if (data.user) setUser(data.user);
        await refreshUserState();

        // Trigger file download cleanly
        const a = document.createElement('a');
        a.href = data.downloadUrl;
        if (data.downloadFilename) {
          a.download = data.downloadFilename;
        }
        document.body.appendChild(a);
        a.click();
        a.remove();

        showToast(
          lang === 'fr'
            ? `Téléchargement lancé : ${title.titleFr || title.title}`
            : `Download started: ${title.title}`
        );
      } catch {
        showToast('Network error starting download.');
      }
    },
    [userToken, hasActiveSubscription, lang, refreshUserState, showToast]
  );

  const toggleWatchlist = useCallback(
    async (titleId: string) => {
      if (!userToken) {
        setAuthModalInitialMode('login');
        setShowAuthModal(true);
        showToast(lang === 'fr' ? 'Connectez-vous pour enregistrer.' : 'Sign in to save to your Watchlist.');
        return;
      }
      try {
        const res = await fetch('/api/watchlist/toggle', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({ titleId }),
        });
        if (res.ok) {
          const data = await res.json();
          setWatchlist(data.watchlist || []);
        }
      } catch {
        // ignore
      }
    },
    [userToken, lang, showToast]
  );

  const setCustomerAuth = useCallback((token: string | null, profile: UserProfile | null) => {
    setUserToken(token);
    setUser(profile);
  }, []);

  const setAdminAuth = useCallback((token: string | null, username: string | null) => {
    setAdminToken(token);
    setAdminUsername(username);
  }, []);

  const logoutCustomer = useCallback(() => {
    setUserToken(null);
    setUser(null);
    setWatchlist([]);
    setHistory([]);
    setDownloads([]);
    setActiveStreams([]);
    showToast(lang === 'fr' ? 'Déconnecté.' : 'Signed out.');
  }, [lang, showToast]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        page,
        navigate,
        goBack,
        goNext,
        canGoBack: pageHistory.length > 1,
        titles,
        settings,
        refreshCatalog,
        user,
        userToken,
        watchlist,
        history,
        downloads,
        activeStreams,
        notifications,
        requests,
        adminToken,
        adminUsername,
        setAdminAuth,
        setCustomerAuth,
        refreshUserState,
        refreshNotifications,
        refreshRequests,
        logoutCustomer,
        hasActiveSubscription,
        selectedTitle,
        setSelectedTitle,
        playingContext,
        closePlayer,
        openWatch,
        triggerDownload,
        toggleWatchlist,
        showAuthModal,
        setShowAuthModal,
        authModalInitialMode,
        setAuthModalInitialMode,
        showSubModal,
        setShowSubModal,
        toast,
        showToast,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
