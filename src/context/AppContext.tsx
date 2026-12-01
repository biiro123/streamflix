import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  fetchPublishedTitlesFromFirestore,
  persistTitleToFirestore,
  signInWithGooglePopup,
  signOutFirebase,
  syncUserProfileToFirestore,
} from '../firebase';
import { NAV_ORDER, translations } from '../i18n/translations';
import type {
  ActiveStreamSession,
  AppSettings,
  DownloadLedgerEntry,
  Episode,
  Language,
  MarketingBanner,
  MovieRequest,
  NavPage,
  NotificationItem,
  StaffUser,
  TitleItem,
  UserProfile,
  WatchHistoryItem,
} from '../types';

export type AuthModalMode = 'login' | 'register' | 'forgot' | 'pair';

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
  banners: MarketingBanner[];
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
  adminStaff: StaffUser | null;
  isAdminLoggedIn: boolean;
  setAdminAuth: (token: string | null, username: string | null, staff?: StaffUser | null) => void;
  setCustomerAuth: (token: string | null, user: UserProfile | null) => void;
  loginWithGoogle: () => Promise<boolean>;
  googleLoading: boolean;
  showGoogleWelcome: boolean;
  dismissGoogleWelcome: () => void;
  initialPairCode: string | null;
  completeDevicePairing: (code: string) => Promise<{ ok: boolean; error?: string }>;
  refreshUserState: (overrideToken?: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshRequests: () => Promise<void>;
  logoutCustomer: () => void;
  hasActiveSubscription: boolean;
  selectedTitle: TitleItem | null;
  setSelectedTitle: (title: TitleItem | null) => void;
  shareTarget: TitleItem | null;
  setShareTarget: (title: TitleItem | null) => void;
  playingContext: { title: TitleItem; episode?: Episode; seasonNumber?: number } | null;
  closePlayer: () => void;
  openWatch: (title: TitleItem, episode?: Episode, seasonNumber?: number) => void;
  triggerDownload: (title: TitleItem, seasonNumber?: number) => Promise<void>;
  toggleWatchlist: (titleId: string) => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (v: boolean) => void;
  authModalInitialMode: AuthModalMode;
  setAuthModalInitialMode: (m: AuthModalMode) => void;
  authFromAdminTab: boolean;
  setAuthFromAdminTab: (v: boolean) => void;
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
  const [banners, setBanners] = useState<MarketingBanner[]>([]);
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
  const [adminStaff, setAdminStaff] = useState<StaffUser | null>(null);

  const [selectedTitle, setSelectedTitle] = useState<TitleItem | null>(null);
  const [shareTarget, setShareTarget] = useState<TitleItem | null>(null);
  const [playingContext, setPlayingContext] = useState<{
    title: TitleItem;
    episode?: Episode;
    seasonNumber?: number;
  } | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<AuthModalMode>('login');
  const [authFromAdminTab, setAuthFromAdminTab] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showGoogleWelcome, setShowGoogleWelcome] = useState(true);
  const [initialPairCode, setInitialPairCode] = useState<string | null>(null);
  const [pendingSharedTitleId, setPendingSharedTitleId] = useState<string | null>(null);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(auth.currentUser?.uid || null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUid(fbUser?.uid || null);
    });
    return () => unsub();
  }, []);

  const isAdminLoggedIn = Boolean(adminToken);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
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
      const [apiRes, firestoreTitles] = await Promise.all([
        fetch('/api/catalog').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchPublishedTitlesFromFirestore().catch(() => [] as TitleItem[]),
      ]);

      const serverTitles: TitleItem[] = Array.isArray(apiRes?.titles) ? apiRes.titles : [];
      const mergedMap = new Map<string, TitleItem>();
      for (const item of serverTitles) {
        mergedMap.set(item.id, item);
      }
      for (const fItem of firestoreTitles) {
        const existing = mergedMap.get(fItem.id);
        if (!existing) {
          mergedMap.set(fItem.id, fItem);
        } else {
          const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
          const remoteTime = new Date(fItem.updatedAt || fItem.createdAt || 0).getTime();
          if (remoteTime > existingTime) {
            mergedMap.set(fItem.id, fItem);
          }
        }
      }
      setTitles(Array.from(mergedMap.values()));

      if (apiRes?.settings) setSettings(apiRes.settings);
      if (Array.isArray(apiRes?.banners)) setBanners(apiRes.banners);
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

  // Bidirectional sync between Server Store & Firestore when admin is logged in (persists movies across republishing)
  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    (async () => {
      try {
        const [fTitles, adminCatRes] = await Promise.all([
          fetchPublishedTitlesFromFirestore().catch(() => [] as TitleItem[]),
          fetch('/api/admin/catalog', { headers: { Authorization: `Bearer ${adminToken}` } })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (cancelled) return;

        if (fTitles.length > 0) {
          await fetch('/api/admin/titles/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({ titles: fTitles }),
          }).catch(() => {});
        }

        const localTitles: TitleItem[] = Array.isArray(adminCatRes?.titles) ? adminCatRes.titles : [];
        if (firebaseUid && localTitles.length > 0) {
          const remoteMap = new Map<string, TitleItem>(fTitles.map((t) => [t.id, t]));
          const toPush = localTitles.filter((lt) => {
            const rt = remoteMap.get(lt.id);
            if (!rt) return true;
            const ltTime = new Date(lt.updatedAt || lt.createdAt || 0).getTime();
            const rtTime = new Date(rt.updatedAt || rt.createdAt || 0).getTime();
            return ltTime > rtTime;
          });
          await Promise.allSettled(toPush.map((t) => persistTitleToFirestore(t)));
        }

        if (!cancelled) {
          await refreshCatalog();
        }
      } catch {
        // ignore non-fatal sync error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adminToken, firebaseUid, refreshCatalog]);

  // Parse shared movie (?title=...) and QR device pairing (?pairCode=...) links on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedTitleId = params.get('title');
    const pairCode = params.get('pairCode');
    if (sharedTitleId) {
      setPendingSharedTitleId(sharedTitleId);
      setShowGoogleWelcome(false);
    }
    if (pairCode) {
      const clean = pairCode.trim().toUpperCase();
      setInitialPairCode(clean);
      setShowGoogleWelcome(false);
      // Automatically complete QR pairing if arriving via scanned QR link
      const ua = navigator.userAgent;
      const isMobile = /android|iphone|ipad/i.test(ua);
      fetch('/api/devices/pair-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairCode: clean,
          deviceName: isMobile ? 'QR Linked Mobile' : 'QR Linked Browser / TV',
          platform: isMobile ? 'Mobile QR' : 'Web / TV QR',
        }),
      })
        .then(async (r) => ({ ok: r.ok, data: await r.json() }))
        .then(({ ok, data }) => {
          if (ok && data.token && data.user) {
            setUserToken(data.token);
            setUser(data.user);
            setInitialPairCode(null);
            showToast(
              lang === 'fr'
                ? 'Appareil connecté via QR Code avec succès !'
                : 'Device linked via QR code! Welcome to StreamFlix.'
            );
            window.history.replaceState({}, '', window.location.pathname);
          } else {
            setAuthModalInitialMode('pair');
            setShowAuthModal(true);
          }
        })
        .catch(() => {
          setAuthModalInitialMode('pair');
          setShowAuthModal(true);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingSharedTitleId || titles.length === 0) return;
    const match = titles.find((item) => item.id === pendingSharedTitleId);
    if (match) {
      setSelectedTitle(match);
      setPendingSharedTitleId(null);
    }
  }, [pendingSharedTitleId, titles]);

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
    isAdminLoggedIn ||
      (user?.subscription &&
        (user.subscription.status === 'active' || user.subscription.status === 'cancelled') &&
        user.subscription.expiresAt &&
        new Date(user.subscription.expiresAt).getTime() > Date.now())
  );

  const openWatch = useCallback(
    (title: TitleItem, episode?: Episode, seasonNumber?: number) => {
      if (isAdminLoggedIn || title.isFree || hasActiveSubscription) {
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
            ? 'Créez un compte ou connectez-vous avec Google pour regarder ce titre.'
            : 'Sign in with Google or register, then activate your pass to watch this title.'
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
    [isAdminLoggedIn, hasActiveSubscription, user, lang, showToast]
  );

  const closePlayer = useCallback(() => {
    setPlayingContext(null);
    refreshUserState();
  }, [refreshUserState]);

  const triggerDownload = useCallback(
    async (title: TitleItem, seasonNumber?: number) => {
      if (!isAdminLoggedIn && !title.isFree && !userToken) {
        setAuthModalInitialMode('register');
        setShowAuthModal(true);
        showToast(lang === 'fr' ? 'Connectez-vous pour télécharger.' : 'Sign in first to download.');
        return;
      }
      if (!isAdminLoggedIn && !title.isFree && !hasActiveSubscription) {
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
        if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
        else if (userToken) headers.Authorization = `Bearer ${userToken}`;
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
        if (userToken) await refreshUserState();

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
    [isAdminLoggedIn, adminToken, userToken, hasActiveSubscription, lang, refreshUserState, showToast]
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
    if (token) setShowGoogleWelcome(false);
  }, []);

  const setAdminAuth = useCallback((token: string | null, username: string | null, staff?: StaffUser | null) => {
    setAdminToken(token);
    setAdminUsername(username);
    setAdminStaff(staff ?? null);
    if (token) setShowGoogleWelcome(false);
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    setGoogleLoading(true);
    try {
      const { firebaseUser, idToken } = await signInWithGooglePopup();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, language: lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Google sign-in verification failed.');
        return false;
      }
      setUserToken(data.token);
      setUser(data.user);
      setShowGoogleWelcome(false);
      setShowAuthModal(false);

      if (data.adminToken) {
        setAdminToken(data.adminToken);
        setAdminUsername(data.adminUsername || firebaseUser.email || 'Admin');
        setAdminStaff(data.adminStaff || null);
      }

      syncUserProfileToFirestore(firebaseUser.uid, data.user).catch(() => {});
      await refreshUserState(data.token);

      showToast(
        data.adminToken
          ? lang === 'fr'
            ? `Connecté avec Google (Accès Admin Gratuit activé) : ${data.user.fullName}`
            : `Signed in with Google (Free Admin Access unlocked): ${data.user.fullName}`
          : lang === 'fr'
          ? `Bienvenue sur StreamFlix, ${data.user.fullName} !`
          : `Welcome to StreamFlix, ${data.user.fullName}!`
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast(msg);
      }
      return false;
    } finally {
      setGoogleLoading(false);
    }
  }, [lang, refreshUserState, showToast]);

  const completeDevicePairing = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const ua = navigator.userAgent;
        const isMobile = /android|iphone|ipad/i.test(ua);
        const res = await fetch('/api/devices/pair-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pairCode: code.trim().toUpperCase(),
            deviceName: isMobile ? 'Linked Phone / Tablet' : 'Linked Smart TV / Browser',
            platform: isMobile ? 'Mobile QR' : 'Web / TV QR',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Pairing failed.' };
        }
        setUserToken(data.token);
        setUser(data.user);
        setShowGoogleWelcome(false);
        setShowAuthModal(false);
        setInitialPairCode(null);
        await refreshUserState(data.token);
        showToast(
          lang === 'fr'
            ? 'Appareil associé par QR Code avec succès !'
            : 'Device linked via QR code successfully!'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error linking device.' };
      }
    },
    [lang, refreshUserState, showToast]
  );

  const dismissGoogleWelcome = useCallback(() => {
    setShowGoogleWelcome(false);
  }, []);

  const logoutCustomer = useCallback(() => {
    setUserToken(null);
    setUser(null);
    setAdminToken(null);
    setAdminUsername(null);
    setAdminStaff(null);
    setWatchlist([]);
    setHistory([]);
    setDownloads([]);
    setActiveStreams([]);
    setPage((prev) => (prev === 'admin' ? 'home' : prev));
    signOutFirebase().catch(() => {});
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
        banners,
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
        adminStaff,
        isAdminLoggedIn,
        setAdminAuth,
        setCustomerAuth,
        loginWithGoogle,
        googleLoading,
        showGoogleWelcome,
        dismissGoogleWelcome,
        initialPairCode,
        completeDevicePairing,
        refreshUserState,
        refreshNotifications,
        refreshRequests,
        logoutCustomer,
        hasActiveSubscription,
        selectedTitle,
        setSelectedTitle,
        shareTarget,
        setShareTarget,
        playingContext,
        closePlayer,
        openWatch,
        triggerDownload,
        toggleWatchlist,
        showAuthModal,
        setShowAuthModal,
        authModalInitialMode,
        setAuthModalInitialMode,
        authFromAdminTab,
        setAuthFromAdminTab,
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
