import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, Mail, Phone, QrCode, User, X } from 'lucide-react';
import { useApp, type AuthModalMode } from '../context/AppContext';
import { signInWithGooglePopup, triggerFirebasePasswordResetEmail } from '../firebase';

export const GoogleBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.24 1.25-.97 2.31-2.06 3.02l3.33 2.58c1.94-1.79 3.06-4.43 3.06-7.55 0-.72-.06-1.42-.19-2.1H12z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.77 0 5.1-.92 6.8-2.49l-3.33-2.58c-.92.62-2.1.99-3.47.99-2.67 0-4.93-1.8-5.74-4.23H2.82v2.66C4.51 19.72 7.98 22 12 22z"
    />
    <path
      fill="#4A90E2"
      d="M6.26 13.69c-.21-.62-.33-1.28-.33-1.96s.12-1.34.33-1.96V7.11H2.82A9.97 9.97 0 0 0 2 11.73c0 1.61.39 3.13.82 4.62l3.44-2.66z"
    />
    <path
      fill="#FBBC05"
      d="M12 5.54c1.51 0 2.86.52 3.92 1.54l2.94-2.94C17.09 2.5 14.77 1.46 12 1.46 7.98 1.46 4.51 3.74 2.82 7.11l3.44 2.66c.81-2.43 3.07-4.23 5.74-4.23z"
    />
  </svg>
);

export const AuthModal: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    authModalInitialMode,
    setCustomerAuth,
    refreshUserState,
    loginWithGoogle,
    googleLoading,
    initialPairCode,
    completeDevicePairing,
    lang,
    t,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<AuthModalMode>(authModalInitialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Forgot password state
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotInfo, setForgotInfo] = useState<string | null>(null);
  const [verificationValue, setVerificationValue] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Pair device state
  const [pairCodeInput, setPairCodeInput] = useState(initialPairCode || '');

  useEffect(() => {
    setMode(authModalInitialMode);
    setError(null);
    setSavedNotice(false);
    setForgotStep('request');
    setForgotInfo(null);
    setVerificationValue('');
    setNewPassword('');
    if (initialPairCode) setPairCodeInput(initialPairCode);
  }, [authModalInitialMode, showAuthModal, initialPairCode]);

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

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not initiate password reset.');
        setLoading(false);
        return;
      }
      setForgotInfo(data.message || 'Verification ready.');
      setForgotStep('verify');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetWithCodeOrPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, verificationValue, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Reset verification failed.');
        setLoading(false);
        return;
      }
      setCustomerAuth(data.token, data.user);
      await refreshUserState(data.token);
      setShowAuthModal(false);
      showToast(
        lang === 'fr'
          ? 'Mot de passe réinitialisé et connecté !'
          : 'Password updated! You are now signed in.'
      );
    } catch {
      setError('Network error resetting password.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetViaGoogle = async () => {
    if (!newPassword || newPassword.length < 6) {
      setError(
        lang === 'fr'
          ? 'Entrez d’abord votre nouveau mot de passe (min 6 caractères).'
          : 'Enter your new password (min 6 characters) first, then verify with Google.'
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const res = await fetch('/api/auth/reset-password-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, email: email.trim() || undefined, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Google reset verification failed.');
        setLoading(false);
        return;
      }
      setCustomerAuth(data.token, data.user);
      await refreshUserState(data.token);
      setShowAuthModal(false);
      showToast(
        lang === 'fr'
          ? 'Mot de passe réinitialisé via Google !'
          : 'Password reset verified via Google! Signed in.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google verification cancelled.');
    } finally {
      setLoading(false);
    }
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await completeDevicePairing(pairCodeInput);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Invalid or expired pairing code.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="my-auto w-full max-w-md rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-[var(--sf-text)] shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            {savedNotice
              ? lang === 'fr'
                ? 'Compte Créé'
                : 'Account Created'
              : mode === 'forgot'
              ? t('resetPassword')
              : mode === 'pair'
              ? t('pairDevice')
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
            {(mode === 'login' || mode === 'register') && (
              <>
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => loginWithGoogle()}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-white/20 bg-white text-[#111111] hover:bg-white/90 disabled:opacity-60 py-2.5 px-4 text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <GoogleBadgeIcon className="w-4 h-4" />
                  <span>{googleLoading ? '...' : t('continueWithGoogle')}</span>
                </button>

                <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--sf-text-muted)]">
                  <div className="h-px flex-1 bg-[var(--sf-border)]" />
                  <span>{lang === 'fr' ? 'ou avec e-mail' : 'or with email'}</span>
                  <div className="h-px flex-1 bg-[var(--sf-border)]" />
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--sf-bg)] border border-[var(--sf-border)]">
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

                <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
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
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-[var(--sf-text-muted)]">
                        {lang === 'fr' ? 'Mot de passe (min 6 caractères)' : 'Password (min 6 characters)'}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError(null);
                          }}
                          className="text-xs font-semibold text-[#E50914] hover:underline"
                        >
                          {t('forgotPassword')}
                        </button>
                      )}
                    </div>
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
                    {loading ? '...' : mode === 'register' ? t('register') : t('signIn')}
                  </button>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('pair');
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#E50914]" />
                      <span>
                        {lang === 'fr'
                          ? 'Connecter un appareil avec un code QR'
                          : 'Link this device with a QR pairing code'}
                      </span>
                    </button>
                  </div>
                </form>
              </>
            )}

            {mode === 'forgot' && (
              <div className="mt-4 space-y-4">
                {forgotStep === 'request' ? (
                  <form onSubmit={handleForgotRequest} className="space-y-3.5">
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      {lang === 'fr'
                        ? 'Entrez votre e-mail enregistré. Vous pourrez réinitialiser via votre téléphone Mobile Money, un code support ou Google.'
                        : 'Enter your registered email address to verify via Google, your Mobile Money phone number, or a support reset code.'}
                    </p>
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
                          className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm"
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
                      className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-2.5 text-sm font-semibold text-white min-h-[44px]"
                    >
                      {loading ? '...' : lang === 'fr' ? 'Continuer' : 'Continue Reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!email.includes('@')) {
                          setError('Enter your email first to receive a Firebase reset email.');
                          return;
                        }
                        triggerFirebasePasswordResetEmail(email)
                          .then(() => showToast('Password reset email sent if account uses Firebase Auth.'))
                          .catch((err) => setError(err instanceof Error ? err.message : 'Could not send email.'));
                      }}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] py-2 text-xs font-semibold text-[var(--sf-text-muted)] hover:text-white"
                    >
                      {lang === 'fr' ? 'Envoyer un e-mail de réinitialisation' : 'Send Firebase Reset Email'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetWithCodeOrPhone} className="space-y-3.5">
                    {forgotInfo && (
                      <div className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 p-3 text-xs text-white">
                        {forgotInfo}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                        {lang === 'fr' ? 'Nouveau mot de passe (min 6)' : 'New Password (min 6 chars)'}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleResetViaGoogle}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white text-[#111111] hover:bg-white/90 py-2.5 text-xs font-semibold min-h-[42px]"
                    >
                      <GoogleBadgeIcon className="w-4 h-4" />
                      <span>
                        {lang === 'fr' ? 'Vérifier & Réinitialiser avec Google' : 'Verify & Reset with Google'}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 text-[11px] text-[var(--sf-text-muted)]">
                      <div className="h-px flex-1 bg-[var(--sf-border)]" />
                      <span>{lang === 'fr' ? 'ou téléphone / code support' : 'or phone / support code'}</span>
                      <div className="h-px flex-1 bg-[var(--sf-border)]" />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                        {lang === 'fr'
                          ? 'Téléphone enregistré OU code à 6 chiffres'
                          : 'Registered Phone OR 6-Digit Support Code'}
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
                        <input
                          type="text"
                          required
                          value={verificationValue}
                          onChange={(e) => setVerificationValue(e.target.value)}
                          placeholder="0778612875 or 123456"
                          className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2.5 text-sm"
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
                      className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-2.5 text-sm font-semibold text-white min-h-[44px]"
                    >
                      {loading ? '...' : t('resetPassword')}
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="w-full text-center text-xs text-[var(--sf-text-muted)] hover:text-white"
                >
                  {lang === 'fr' ? 'Retour à la connexion' : 'Back to Sign In'}
                </button>
              </div>
            )}

            {mode === 'pair' && (
              <form onSubmit={handlePairSubmit} className="mt-4 space-y-4">
                <p className="text-xs text-[var(--sf-text-muted)]">
                  {lang === 'fr'
                    ? 'Ouvrez Mon Compte sur votre téléphone principal pour générer un code QR, puis scannez-le ou saisissez le code ci-dessous.'
                    : 'Open My Account on your signed-in device to generate a QR code, or enter the 6-character pairing code below to link this device instantly.'}
                </p>
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                    {t('enterPairCode')}
                  </label>
                  <input
                    type="text"
                    required
                    value={pairCodeInput}
                    onChange={(e) => setPairCodeInput(e.target.value.toUpperCase())}
                    placeholder="SF1A2B"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-center font-mono-num text-lg tracking-widest uppercase"
                  />
                </div>
                {error && (
                  <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-2.5 text-sm font-semibold text-white min-h-[44px]"
                >
                  {loading ? '...' : t('pairDevice')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="w-full text-center text-xs text-[var(--sf-text-muted)] hover:text-white"
                >
                  {lang === 'fr' ? 'Retour à la connexion' : 'Back to Sign In'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
