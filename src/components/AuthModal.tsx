import React, { useState } from 'react';
import { CheckCircle2, Lock, Mail, Phone, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AuthModal: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    authModalInitialMode,
    setCustomerAuth,
    refreshUserState,
    lang,
    t,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>(authModalInitialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  React.useEffect(() => {
    setMode(authModalInitialMode);
    setError(null);
    setSavedNotice(false);
  }, [authModalInitialMode, showAuthModal]);

  if (!showAuthModal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { email, password, fullName, phone, language: lang }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
        setLoading(false);
        return;
      }

      setCustomerAuth(data.token, data.user);
      await refreshUserState(data.token);

      if (mode === 'register' && data.saveAccountNotice) {
        setSavedNotice(true);
        showToast(t('saveAccountAlert'));
      } else {
        setShowAuthModal(false);
        showToast(lang === 'fr' ? 'Connexion réussie !' : 'Welcome back to StreamFlix!');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-[var(--sf-text)] shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            {savedNotice
              ? lang === 'fr'
                ? 'Compte Créé'
                : 'Account Created'
              : mode === 'register'
              ? t('register')
              : t('signIn')}
          </h2>
          <button
            type="button"
            onClick={() => setShowAuthModal(false)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {savedNotice ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
              <div className="text-sm space-y-1.5">
                <p className="font-semibold text-white">{t('saveAccountAlert')}</p>
                <p className="text-xs text-[#B3B3B3]">
                  Email: <strong className="text-white">{email}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[44px]"
            >
              {lang === 'fr' ? 'Continuer sur StreamFlix' : 'Continue to StreamFlix'}
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--sf-bg)] border border-[var(--sf-border)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login' ? 'bg-[#E50914] text-white' : 'text-[var(--sf-text-muted)]'
                }`}
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register' ? 'bg-[#E50914] text-white' : 'text-[var(--sf-text-muted)]'
                }`}
              >
                {t('register')}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                      {lang === 'fr' ? 'Nom Complet' : 'Full Name'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Jean Mukasa"
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#E50914]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                      {lang === 'fr' ? 'Téléphone Mobile Money' : 'Mobile Money Phone'}
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0778612875"
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#E50914]"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#E50914]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                  {lang === 'fr' ? 'Mot de passe (min 6 caractères)' : 'Password (min 6 characters)'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-[#E50914]"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] disabled:opacity-60 py-3 text-sm font-semibold text-white transition-colors min-h-[44px]"
              >
                {loading
                  ? '...'
                  : mode === 'register'
                  ? t('register')
                  : t('signIn')}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
