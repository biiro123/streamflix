import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  CheckCheck,
  Clock,
  CreditCard,
  Download,
  HardDrive,
  LogOut,
  MessageSquarePlus,
  Monitor,
  Play,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PagePager } from '../PagePager';
import { TitleCard } from '../TitleCard';

export const WatchlistView: React.FC = () => {
  const { titles, watchlist, history, user, setShowAuthModal, t } = useApp();

  const savedIds = new Set(watchlist);
  const watchedIds = new Set(history.map((h) => h.titleId));
  const combined = titles.filter((item) => savedIds.has(item.id) || watchedIds.has(item.id));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <Bookmark className="w-5 h-5 text-[#E50914]" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_watchlist')}</h1>
      </div>

      {!user ? (
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-center space-y-3">
          <p className="text-sm text-[var(--sf-text-muted)]">Sign in to view your saved Watchlist and watched movies.</p>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="rounded-lg bg-[#E50914] px-5 py-2.5 text-sm font-semibold text-white"
          >
            {t('signIn')}
          </button>
        </div>
      ) : combined.length === 0 ? (
        <p className="text-sm text-[var(--sf-text-muted)] py-10">
          Your watchlist is empty. Tap the bookmark icon on any movie or series to save it here.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {combined.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      )}
      <PagePager current="watchlist" />
    </div>
  );
};

export const WatchHistoryView: React.FC = () => {
  const { history, titles, lang, t, openWatch, user, setShowAuthModal } = useApp();

  const sortedHistory = [...history].sort(
    (a, b) => new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime()
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <Clock className="w-5 h-5 text-[#E50914]" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_history')}</h1>
      </div>

      {!user ? (
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-center space-y-3">
          <p className="text-sm text-[var(--sf-text-muted)]">Sign in to track and resume everything you watch across devices.</p>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="rounded-lg bg-[#E50914] px-5 py-2.5 text-sm font-semibold text-white"
          >
            {t('signIn')}
          </button>
        </div>
      ) : sortedHistory.length === 0 ? (
        <p className="text-sm text-[var(--sf-text-muted)] py-10">No playback history yet.</p>
      ) : (
        <div className="space-y-3">
          {sortedHistory.map((entry, i) => {
            const title = titles.find((x) => x.id === entry.titleId);
            if (!title) return null;
            const titleText = lang === 'fr' && title.titleFr ? title.titleFr : title.title;
            return (
              <div
                key={`${entry.titleId}-${entry.episodeId || i}`}
                className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={title.posterUrl}
                    alt={titleText}
                    referrerPolicy="no-referrer"
                    className="w-14 h-20 object-cover rounded-lg shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-sm sm:text-base truncate">
                      {titleText}
                      {entry.seasonNumber ? ` · S${entry.seasonNumber}` : ''}
                    </div>
                    <div className="text-xs text-[var(--sf-text-muted)] mt-0.5">
                      {title.vjName} · {new Date(entry.watchedAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openWatch(title)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white shrink-0 min-h-[40px]"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{t('resumeWatching')}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      <PagePager current="history" />
    </div>
  );
};

export const MovieRequestsView: React.FC = () => {
  const { requests, refreshRequests, userToken, setShowAuthModal, t, showToast } = useApp();
  const [movieName, setMovieName] = useState('');
  const [movieType, setMovieType] = useState('Action');
  const [vjName, setVjName] = useState('VJ Junior');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToken) {
      setShowAuthModal(true);
      showToast('Please sign in to submit a movie request.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ movieName, movieType, vjName }),
      });
      if (res.ok) {
        setMovieName('');
        await refreshRequests();
        showToast('Movie request submitted! Status: Pending');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2.5">
        <MessageSquarePlus className="w-5 h-5 text-[#E50914]" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_requests')}</h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
            {t('movieNameLabel')}
          </label>
          <input
            type="text"
            required
            value={movieName}
            onChange={(e) => setMovieName(e.target.value)}
            placeholder="e.g. Gladiator II"
            className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
            {t('movieTypeLabel')}
          </label>
          <select
            value={movieType}
            onChange={(e) => setMovieType(e.target.value)}
            className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2.5 text-sm"
          >
            {['Action', 'Crime', 'Adventure', 'Romance', 'War', 'Detective', 'Horror', 'Bollywood', 'Hollywood', 'Series'].map(
              (type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              )
            )}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
            {t('vjNameLabel')}
          </label>
          <input
            type="text"
            value={vjName}
            onChange={(e) => setVjName(e.target.value)}
            placeholder="VJ Junior / VJ Ice P"
            className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[#E50914] hover:bg-[#f41824] px-4 py-2.5 text-sm font-semibold text-white min-h-[42px]"
        >
          {t('submitRequest')}
        </button>
      </form>

      <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
            <tr>
              <th className="p-3.5 font-semibold">Movie Requested</th>
              <th className="p-3.5 font-semibold">Type</th>
              <th className="p-3.5 font-semibold">VJ</th>
              <th className="p-3.5 font-semibold">Status</th>
              <th className="p-3.5 font-semibold">Admin Message</th>
              <th className="p-3.5 font-semibold">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--sf-border)]">
            {requests.map((r) => (
              <tr key={r.id}>
                <td className="p-3.5 font-semibold">{r.movieName}</td>
                <td className="p-3.5 text-[var(--sf-text-muted)]">{r.movieType}</td>
                <td className="p-3.5 text-[var(--sf-text-muted)]">{r.vjName}</td>
                <td className="p-3.5">
                  <span
                    className={`font-semibold ${
                      r.status === 'uploaded' ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {r.status === 'uploaded' ? t('statusUploaded') : t('statusPending')}
                  </span>
                </td>
                <td className="p-3.5 text-[var(--sf-text-muted)]">{r.adminMessage || '—'}</td>
                <td className="p-3.5 font-mono-num text-[var(--sf-text-muted)] whitespace-nowrap">
                  {new Date(r.createdAt).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PagePager current="requests" />
    </div>
  );
};

export const NotificationsView: React.FC = () => {
  const {
    notifications,
    refreshNotifications,
    titles,
    history,
    userToken,
    lang,
    t,
    setSelectedTitle,
    showToast,
  } = useApp();

  const watchedSet = new Set(history.map((h) => h.titleId));
  const latestUnwatched = [...titles]
    .filter((item) => !watchedSet.has(item.id))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  const markAllRead = async () => {
    if (!userToken) {
      showToast('Sign in to save notification read status.');
      return;
    }
    await fetch('/api/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    await refreshNotifications();
    showToast('All notifications marked as read.');
  };

  const clearAll = async () => {
    if (!userToken) {
      showToast('Sign in to clear notifications.');
      return;
    }
    await fetch('/api/notifications/clear', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    await refreshNotifications();
    showToast('Notifications cleared.');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-[#E50914]" />
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_notifications')}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
          >
            <CheckCheck className="w-4 h-4 text-[#22C55E]" />
            <span>{t('markAllRead')}</span>
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
          >
            <Trash2 className="w-4 h-4 text-[#E50914]" />
            <span>{t('clearAll')}</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {notifications.length === 0 ? (
          <p className="text-sm text-[var(--sf-text-muted)] py-6">No new notifications.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.read
                  ? 'border-[var(--sf-border)] bg-[var(--sf-surface)]/50'
                  : 'border-[#E50914]/50 bg-[var(--sf-surface)]'
              }`}
            >
              <div>
                <div className="font-semibold text-sm">
                  {lang === 'fr' && n.titleFr ? n.titleFr : n.title}
                </div>
                <p className="text-xs text-[var(--sf-text-muted)] mt-1">
                  {lang === 'fr' && n.messageFr ? n.messageFr : n.message}
                </p>
              </div>
              <span className="text-xs font-mono-num text-[var(--sf-text-muted)] shrink-0">
                {new Date(n.createdAt).toLocaleDateString()}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Latest Uploaded & Not Yet Watched */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold">{t('unwatchedHighlights')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {latestUnwatched.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelectedTitle(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setSelectedTitle(item)}
              className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3 cursor-pointer hover:border-[#E50914]"
            >
              <div className="aspect-[3/4] rounded-lg overflow-hidden mb-2">
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="text-sm font-semibold truncate">
                {lang === 'fr' && item.titleFr ? item.titleFr : item.title}
              </div>
              <div className="text-xs text-[var(--sf-text-muted)]">
                {item.vjName} · {item.year}
              </div>
            </div>
          ))}
        </div>
      </div>

      <PagePager current="notifications" />
    </div>
  );
};

export const AccountView: React.FC = () => {
  const {
    user,
    userToken,
    hasActiveSubscription,
    activeStreams,
    downloads,
    setShowAuthModal,
    setAuthModalInitialMode,
    setShowSubModal,
    logoutCustomer,
    refreshUserState,
    setCustomerAuth,
    navigate,
    lang,
    setLang,
    t,
    showToast,
  } = useApp();

  if (!user || !userToken) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_account')}</h1>
        <div className="rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 text-center max-w-lg mx-auto space-y-4">
          <User className="w-10 h-10 text-[#E50914] mx-auto" />
          <h2 className="font-display text-xl font-bold">StreamFlix Account</h2>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Register or sign in to manage your subscription, 5 simultaneous stream devices, 10 movies + 10 series seasons offline downloads, watchlist, and requests.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setAuthModalInitialMode('login');
                setShowAuthModal(true);
              }}
              className="rounded-lg bg-[#E50914] px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
            >
              {t('signIn')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthModalInitialMode('register');
                setShowAuthModal(true);
              }}
              className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-5 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              {t('register')}
            </button>
          </div>
        </div>
        <PagePager current="account" />
      </div>
    );
  }

  const moviesRemaining = Math.max(0, 10 - (user.subscription.cycleMovieDownloadsUsed || 0));
  const seasonsRemaining = Math.max(0, 10 - (user.subscription.cycleSeasonDownloadsUsed || 0));

  const cancelRenewal = async () => {
    const res = await fetch('/api/subscriptions/cancel', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setCustomerAuth(userToken, data.user);
      showToast('Auto-renewal cancelled. Access remains active until expiry date.');
    }
  };

  const stopDeviceSession = async (sessionId: string) => {
    await fetch(`/api/devices/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    await refreshUserState();
    showToast('Device session disconnected.');
  };

  const togglePrivacy = async (field: 'privacyShowHistory' | 'privacyMarketingConsent', val: boolean) => {
    const res = await fetch('/api/account/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ [field]: val }),
    });
    if (res.ok) {
      const data = await res.json();
      setCustomerAuth(userToken, data.user);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_account')}</h1>
          <p className="text-xs sm:text-sm text-[var(--sf-text-muted)]">
            {user.fullName} · {user.email} {user.phone ? `· ${user.phone}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={logoutCustomer}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] hover:border-[#E50914] px-4 py-2 text-xs font-semibold min-h-[40px]"
        >
          <LogOut className="w-4 h-4 text-[#E50914]" />
          <span>{t('signOut')}</span>
        </button>
      </div>

      {/* Subscription & Offline Allowance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#E50914]" />
              <span>Subscription Status</span>
            </h2>
            <span
              className={`text-xs font-semibold ${
                hasActiveSubscription ? 'text-[#22C55E]' : 'text-[#F59E0B]'
              }`}
            >
              {hasActiveSubscription
                ? user.subscription.status === 'cancelled'
                  ? 'Active (Cancels at expiry)'
                  : 'Active'
                : 'No Active Pass'}
            </span>
          </div>

          <div className="text-xs text-[var(--sf-text-muted)] space-y-1">
            <p>
              Plan: <strong className="text-[var(--sf-text)]">{user.subscription.planId || 'Free Tier'}</strong>
            </p>
            {user.subscription.expiresAt && (
              <p className="tabular-nums">
                Renewal / Expiry Date:{' '}
                <strong className="text-[var(--sf-text)]">
                  {new Date(user.subscription.expiresAt).toLocaleString()}
                </strong>
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowSubModal(true)}
              className="rounded-lg bg-[#E50914] hover:bg-[#f41824] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              {hasActiveSubscription ? 'Renew / Upgrade Pass' : t('subscribeNow')}
            </button>
            {hasActiveSubscription && user.subscription.autoRenew && (
              <button
                type="button"
                onClick={cancelRenewal}
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-4 py-2 text-xs font-semibold min-h-[40px]"
              >
                Cancel Renewal
              </button>
            )}
          </div>
        </div>

        {/* Offline Allowance */}
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#E50914]" />
            <span>{t('offlineAllowance')}</span>
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3.5">
              <div className="text-xs text-[var(--sf-text-muted)]">{t('moviesRemaining')}</div>
              <div className="font-mono-num text-2xl font-bold mt-1">
                {moviesRemaining} <span className="text-xs font-normal text-[var(--sf-text-muted)]">/ 10</span>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3.5">
              <div className="text-xs text-[var(--sf-text-muted)]">{t('seasonsRemaining')}</div>
              <div className="font-mono-num text-2xl font-bold mt-1">
                {seasonsRemaining} <span className="text-xs font-normal text-[var(--sf-text-muted)]">/ 10</span>
              </div>
            </div>
          </div>
          <p className="text-xs text-[var(--sf-text-muted)]">{t('allowanceNote')}</p>
        </div>
      </div>

      {/* 5 Concurrent Devices */}
      <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Monitor className="w-5 h-5 text-[#E50914]" />
            <span>{t('concurrentStreams')}</span>
          </h2>
          <span className="font-mono-num text-xs text-[var(--sf-text-muted)]">
            {activeStreams.length} / 5 active
          </span>
        </div>
        {activeStreams.length === 0 ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No active streaming devices right now.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeStreams.map((s) => (
              <div
                key={s.sessionId}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{s.deviceName}</div>
                  <div className="text-xs text-[var(--sf-text-muted)] truncate">
                    {s.platform} · Watching: {s.titleName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => stopDeviceSession(s.sessionId)}
                  className="rounded-lg border border-[#E50914]/50 px-3 py-1.5 text-xs font-semibold text-[#E50914] hover:bg-[#E50914] hover:text-white transition-colors"
                >
                  {t('stopSession')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy, Preferences & Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#E50914]" />
            <span>Privacy, Security &amp; Preferences</span>
          </h2>
          <label className="flex items-center justify-between text-xs sm:text-sm cursor-pointer">
            <span>Record Watch History across devices</span>
            <input
              type="checkbox"
              checked={user.privacyShowHistory}
              onChange={(e) => togglePrivacy('privacyShowHistory', e.target.checked)}
              className="accent-[#E50914]"
            />
          </label>
          <label className="flex items-center justify-between text-xs sm:text-sm cursor-pointer">
            <span>New Movie &amp; VJ Release Notifications</span>
            <input
              type="checkbox"
              checked={user.privacyMarketingConsent}
              onChange={(e) => togglePrivacy('privacyMarketingConsent', e.target.checked)}
              className="accent-[#E50914]"
            />
          </label>
          <div className="flex items-center justify-between text-xs sm:text-sm pt-2 border-t border-[var(--sf-border)]">
            <span>Preferred Language</span>
            <div className="inline-flex gap-1">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 rounded text-xs font-semibold ${lang === 'en' ? 'bg-[#E50914] text-white' : 'bg-[var(--sf-bg)]'}`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`px-2.5 py-1 rounded text-xs font-semibold ${lang === 'fr' ? 'bg-[#E50914] text-white' : 'bg-[var(--sf-bg)]'}`}
              >
                Français
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">Your Library Shortcuts</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {(['watchlist', 'history', 'requests', 'notifications'] as const).map((dest) => (
              <button
                key={dest}
                type="button"
                onClick={() => navigate(dest)}
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-3 py-3 text-xs font-semibold text-left"
              >
                {t(`nav_${dest}`)}
              </button>
            ))}
          </div>
          {downloads.length > 0 && (
            <div className="pt-2 border-t border-[var(--sf-border)]">
              <div className="text-xs font-semibold text-[var(--sf-text-muted)] mb-1 flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>Recent Offline Downloads ({downloads.length})</span>
              </div>
              <div className="text-xs text-[var(--sf-text-muted)] space-y-1 max-h-24 overflow-y-auto">
                {downloads.slice(0, 4).map((d) => (
                  <div key={d.id} className="truncate">
                    {d.titleName} {d.seasonNumber ? `(S${d.seasonNumber})` : ''} · {d.sizeMb} MB
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <PagePager current="account" />
    </div>
  );
};
