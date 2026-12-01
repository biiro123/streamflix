import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { useApp, type AuthModalMode } from '../context/AppContext';
import { signInWithGooglePopup, triggerFirebasePasswordResetEmail } from '../firebase';
import { StreamFlixLogo } from './StreamFlixLogo';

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
    authFromAdminTab,
    setAuthFromAdminTab,
    setCustomerAuth,
    setAdminAuth,
    navigate,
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
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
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

  // Ensure previous user emails/passwords are never prefilled or shown
  useEffect(() => {
    setMode(authModalInitialMode);
    setIdentifier('');
    setPassword('');
    setFullName('');
    setPhone('');
    setRememberMe(false);
    setError(null);
    setSavedNotice(false);
    setShowPassword(false);
    setForgotStep('request');
    setForgotInfo(null);
    setVerificationValue('');
    setNewPassword('');
    setPairCodeInput(initialPairCode || '');
    try {
      window.localStorage.removeItem('sf_remember_email');
    } catch {
      // ignore
    }
  }, [authModalInitialMode, showAuthModal, initialPairCode]);

  if (!showAuthModal) return null;

  const applyAuthSession = async (data: {
    token: string;
    user: Parameters<typeof setCustomerAuth>[1];
    adminToken?: string | null;
    adminUsername?: string | null;
    adminStaff?: Parameters<typeof setAdminAuth>[2];
    saveAccountNotice?: boolean;
  }) => {
    setCustomerAuth(data.token, data.user);
    if (data.adminToken) {
      setAdminAuth(data.adminToken, data.adminUsername || data.user?.email || 'Admin', data.adminStaff || null);
    } else {
      setAdminAuth(null, null, null);
    }
    await refreshUserState(data.token);

    if (data.adminToken) {
      setAuthFromAdminTab(false);
      setShowAuthModal(false);
      navigate('admin');
      showToast(
        lang === 'fr'
          ? 'Accès Administrateur détecté et activé (lecture gratuite débloquée).'
          : 'Admin access detected! Admin Console & free watching unlocked.'
      );
      return;
    }

    if (mode === 'register' && data.saveAccountNotice) {
      setSavedNotice(true);
      showToast(t('saveAccountAlert'));
    } else {
      setShowAuthModal(false);
      showToast(lang === 'fr' ? 'Connexion réussie !' : 'Welcome back to StreamFlix!');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanId = identifier.trim();
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              identifier: cleanId,
              email: cleanId.includes('@') ? cleanId : undefined,
              username: cleanId.includes('@') ? undefined : cleanId,
              password,
              fullName: fullName.trim(),
              phone: phone.trim(),
              language: lang,
              fromAdminTab: authFromAdminTab,
            }
          : { identifier: cleanId, email: cleanId, password, rememberMe };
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

      setPassword('');
      await applyAuthSession(data);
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
        body: JSON.stringify({ identifier: identifier.trim(), email: identifier.trim() }),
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
        body: JSON.stringify({ identifier: identifier.trim(), email: identifier.trim(), verificationValue, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Reset verification failed.');
        setLoading(false);
        return;
      }
      setNewPassword('');
      setVerificationValue('');
      await applyAuthSession(data);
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
        body: JSON.stringify({
          idToken,
          identifier: identifier.trim() || undefined,
          email: identifier.trim() || undefined,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Google reset verification failed.');
        setLoading(false);
        return;
      }
      setNewPassword('');
      await applyAuthSession(data);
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

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setIdentifier('');
    setPassword('');
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="my-auto w-full max-w-md rounded-2xl border border-white/10 bg-[#121212] p-6 sm:p-7 text-white shadow-2xl">
        <div className="relative flex flex-col items-center text-center mb-5 pt-1">
          <button
            type="button"
            onClick={() => {
              setAuthFromAdminTab(false);
              setShowAuthModal(false);
            }}
            className="absolute right-0 top-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A3A3A3] hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <StreamFlixLogo whiteText className="mb-2" />
          <h2 className="font-display text-xl font-bold text-white">
            {savedNotice
              ? lang === 'fr'
                ? 'Compte Créé'
                : 'Account Created'
              : mode === 'forgot'
              ? t('resetPassword')
              : mode === 'pair'
              ? t('linkFromOtherDevice')
              : authFromAdminTab
              ? mode === 'register'
                ? lang === 'fr'
                  ? 'Inscription Admin'
                  : 'Admin Sign Up'
                : lang === 'fr'
                ? 'Connexion Admin'
                : 'Admin Sign In'
              : mode === 'register'
              ? t('signUp')
              : t('signIn')}
          </h2>
          {authFromAdminTab && !savedNotice && mode !== 'pair' && (
            <p className="mt-1 text-[11px] font-medium text-[#22C55E]">
              {lang === 'fr'
                ? 'Portail Administrateur · Utilisez un nom d’utilisateur ou e-mail + mot de passe'
                : 'Admin Dashboard Portal · Sign in or sign up with username or email'}
            </p>
          )}
        </div>

        {savedNotice ? (
          <div className="mt-2 space-y-4">
            <div className="rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
              <div className="text-sm space-y-1.5">
                <p className="font-semibold text-white">{t('saveAccountAlert')}</p>
                <p className="text-xs text-[#B3B3B3]">
                  {t('usernameOrEmail')}: <strong className="text-white">{identifier}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[46px]"
            >
              {lang === 'fr' ? 'Continuer sur StreamFlix' : 'Continue to StreamFlix'}
            </button>
          </div>
        ) : (
          <>
            {(mode === 'login' || mode === 'register') && (
              <div>
                <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-white mb-2">
                          {lang === 'fr' ? 'Nom Complet (Optionnel)' : 'Full Name (Optional)'}
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            autoComplete="off"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Jean Mukasa"
                            className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-4 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914] transition-colors"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-white mb-2">
                          {lang === 'fr' ? 'Téléphone Mobile Money (Optionnel)' : 'Mobile Money Phone (Optional)'}
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            autoComplete="off"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="0778612875"
                            className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-4 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914] transition-colors"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-white mb-2">
                      {t('usernameOrEmail')}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        name="sf_login_identifier"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={t('enterUsernameOrEmail')}
                        className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-4 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-white mb-2">
                      {t('passwordLabel')}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        name="sf_login_secret"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('enterYourPassword')}
                        className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-11 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[#A3A3A3] hover:text-white transition-colors"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {mode === 'login' && (
                    <div className="flex items-center justify-between pt-0.5">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded-[3px] border flex items-center justify-center transition-colors ${
                            rememberMe
                              ? 'bg-[#E50914] border-[#E50914]'
                              : 'bg-white border-white/80'
                          }`}
                        >
                          {rememberMe && <Check className="w-3 h-3 text-white stroke-[3]" />}
                        </span>
                        <span className="text-sm text-white">{t('rememberMe')}</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-sm font-medium text-[#E50914] hover:underline min-h-[36px] flex items-center"
                      >
                        {t('forgotPassword')}
                      </button>
                    </div>
                  )}

                  {error && (
                    <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] disabled:opacity-60 py-3 text-sm font-semibold text-white transition-colors min-h-[46px]"
                  >
                    {loading ? '...' : mode === 'register' ? t('signUp') : t('signIn')}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-[#A3A3A3]">
                  <div className="h-px flex-1 bg-white/15" />
                  <span>{t('orContinueWith')}</span>
                  <div className="h-px flex-1 bg-white/15" />
                </div>

                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => loginWithGoogle()}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-[#161616] hover:bg-white/5 disabled:opacity-60 py-3 px-4 text-sm font-semibold text-white transition-colors min-h-[46px]"
                >
                  <GoogleBadgeIcon className="w-4 h-4" />
                  <span>{googleLoading ? '...' : 'Google'}</span>
                </button>

                <div className="my-5 flex items-center gap-3 text-xs text-[#A3A3A3]">
                  <div className="h-px flex-1 bg-white/15" />
                  <span>{t('youCanAlso')}</span>
                  <div className="h-px flex-1 bg-white/15" />
                </div>

                <button
                  type="button"
                  onClick={() => switchMode('pair')}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-[#161616] hover:bg-white/5 py-3 px-4 text-sm font-semibold text-white transition-colors min-h-[46px]"
                >
                  <Smartphone className="w-4 h-4 text-[#E50914]" />
                  <span>{t('linkFromOtherDevice')}</span>
                </button>

                <p className="mt-6 text-center text-sm text-[#A3A3A3]">
                  {mode === 'login' ? t('dontHaveAccount') : t('alreadyHaveAccount')}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                    className="font-semibold text-[#E50914] hover:underline"
                  >
                    {mode === 'login' ? t('signUp') : t('signIn')}
                  </button>
                </p>
              </div>
            )}

            {mode === 'forgot' && (
              <div className="mt-2 space-y-4">
                {forgotStep === 'request' ? (
                  <form onSubmit={handleForgotRequest} autoComplete="off" className="space-y-4">
                    <p className="text-xs text-[#A3A3A3] leading-relaxed">
                      {lang === 'fr'
                        ? "Entrez votre nom d'utilisateur ou e-mail enregistré. Vous pourrez réinitialiser via votre téléphone Mobile Money, un code support ou Google."
                        : 'Enter your registered username or email address to verify via Google, your Mobile Money phone number, or a support reset code.'}
                    </p>
                    <div>
                      <label className="block text-sm font-medium text-white mb-2">
                        {t('usernameOrEmail')}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder={t('enterUsernameOrEmail')}
                          className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-4 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914]"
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
                      className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[46px]"
                    >
                      {loading ? '...' : lang === 'fr' ? 'Continuer' : 'Continue Reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!identifier.includes('@')) {
                          setError('Enter an email address to receive a Firebase reset email.');
                          return;
                        }
                        triggerFirebasePasswordResetEmail(identifier)
                          .then(() => showToast('Password reset email sent if account uses Firebase Auth.'))
                          .catch((err) => setError(err instanceof Error ? err.message : 'Could not send email.'));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#161616] hover:bg-white/5 py-2.5 text-xs font-semibold text-[#A3A3A3] hover:text-white min-h-[44px]"
                    >
                      {lang === 'fr' ? 'Envoyer un e-mail de réinitialisation' : 'Send Firebase Reset Email'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetWithCodeOrPhone} autoComplete="off" className="space-y-4">
                    {forgotInfo && (
                      <div className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 p-3 text-xs text-white">
                        {forgotInfo}
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-white mb-2">
                        {lang === 'fr' ? 'Nouveau mot de passe (min 6)' : 'New Password (min 6 chars)'}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder={t('enterYourPassword')}
                          className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-11 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[#A3A3A3] hover:text-white"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleResetViaGoogle}
                      className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-[#161616] hover:bg-white/5 py-3 text-sm font-semibold text-white min-h-[46px]"
                    >
                      <GoogleBadgeIcon className="w-4 h-4" />
                      <span>
                        {lang === 'fr' ? 'Vérifier & Réinitialiser avec Google' : 'Verify & Reset with Google'}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 text-xs text-[#A3A3A3]">
                      <div className="h-px flex-1 bg-white/15" />
                      <span>{lang === 'fr' ? 'ou téléphone / code support' : 'or phone / support code'}</span>
                      <div className="h-px flex-1 bg-white/15" />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-white mb-2">
                        {lang === 'fr'
                          ? 'Téléphone enregistré OU code à 6 chiffres'
                          : 'Registered Phone OR 6-Digit Support Code'}
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          value={verificationValue}
                          onChange={(e) => setVerificationValue(e.target.value)}
                          placeholder="0778612875 or 123456"
                          className="w-full rounded-lg border border-white/15 bg-[#121212] pl-10 pr-4 py-3 text-sm text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914]"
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
                      className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[46px]"
                    >
                      {loading ? '...' : t('resetPassword')}
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center text-sm text-[#A3A3A3] hover:text-white pt-1"
                >
                  {lang === 'fr' ? 'Retour à la connexion' : 'Back to Sign In'}
                </button>
              </div>
            )}

            {mode === 'pair' && (
              <form onSubmit={handlePairSubmit} autoComplete="off" className="mt-2 space-y-4">
                <p className="text-xs text-[#A3A3A3] leading-relaxed">
                  {lang === 'fr'
                    ? 'Ouvrez Mon Compte sur votre téléphone principal pour générer un code QR, puis scannez-le ou saisissez le code ci-dessous.'
                    : 'Open My Account on your signed-in device to generate a QR code, or enter the 6-character pairing code below to link this device instantly.'}
                </p>
                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    {t('enterPairCode')}
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={pairCodeInput}
                    onChange={(e) => setPairCodeInput(e.target.value.toUpperCase())}
                    placeholder="SF1A2B"
                    className="w-full rounded-lg border border-white/15 bg-[#121212] px-4 py-3 text-center font-mono-num text-lg tracking-widest uppercase text-white placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#E50914]"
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
                  className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[46px]"
                >
                  {loading ? '...' : t('pairDevice')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center text-sm text-[#A3A3A3] hover:text-white pt-1"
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
