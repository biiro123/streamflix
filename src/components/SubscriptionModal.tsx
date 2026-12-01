import React, { useState } from 'react';
import { Check, CreditCard, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PaymentMethod, PlanId, TransactionRecord } from '../types';

const PLANS: Array<{
  id: PlanId;
  usd: string;
  ugx: string;
  days: number;
  featured?: boolean;
}> = [
  { id: 'monthly', usd: '$10.00', ugx: '37,000 UGX', days: 30, featured: true },
  { id: 'weekly', usd: '$4.00', ugx: '15,000 UGX', days: 7 },
  { id: 'three_days', usd: '$2.50', ugx: '9,500 UGX', days: 3 },
  { id: 'daily', usd: '$1.00', ugx: '3,800 UGX', days: 1 },
];

export const SubscriptionModal: React.FC = () => {
  const {
    showSubModal,
    setShowSubModal,
    settings,
    user,
    userToken,
    setCustomerAuth,
    refreshUserState,
    setShowAuthModal,
    setAuthModalInitialMode,
    t,
    lang,
    showToast,
  } = useApp();

  const [selectedPlan, setSelectedPlan] = useState<PlanId>('monthly');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mtn_momo');
  const [phoneOrLast4, setPhoneOrLast4] = useState(user?.phone || '');
  const [promoCode, setPromoCode] = useState('');
  const [autoRenew, setAutoRenew] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TransactionRecord | null>(null);

  if (!showSubModal) return null;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToken) {
      setShowSubModal(false);
      setAuthModalInitialMode('register');
      setShowAuthModal(true);
      showToast(lang === 'fr' ? 'Créez un compte avant de payer.' : 'Create or sign into your account first.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          planId: selectedPlan,
          paymentMethod,
          phoneOrLast4,
          autoRenew,
          promoCode: promoCode.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Checkout failed');
        setLoading(false);
        return;
      }
      setCustomerAuth(userToken, data.user);
      await refreshUserState();
      setReceipt(data.transaction);
      showToast(
        lang === 'fr'
          ? 'Abonnement activé avec succès !'
          : 'Subscription activated! All movies & series unlocked.'
      );
    } catch {
      setError('Payment network error.');
    } finally {
      setLoading(false);
    }
  };

  const planLabel = (id: PlanId) => {
    if (id === 'monthly') return t('planMonthlyName');
    if (id === 'weekly') return t('planWeeklyName');
    if (id === 'three_days') return t('planThreeDaysName');
    return t('planDailyName');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 text-[var(--sf-text)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--sf-border)]">
          <div>
            <h2 className="font-display text-xl font-bold">{t('subscriptionRequiredTitle')}</h2>
            <p className="text-xs text-[var(--sf-text-muted)] mt-0.5">{t('subscriptionRequiredDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReceipt(null);
              setShowSubModal(false);
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {receipt ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#22C55E] font-semibold">
                <Check className="w-5 h-5" />
                <span>{lang === 'fr' ? 'Paiement Confirmé' : 'Payment Confirmed & Pass Active'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs pt-2">
                <div className="text-[var(--sf-text-muted)]">Reference</div>
                <div className="font-mono-num font-semibold text-right">{receipt.reference}</div>
                <div className="text-[var(--sf-text-muted)]">Plan</div>
                <div className="font-semibold text-right">{planLabel(receipt.planId)}</div>
                <div className="text-[var(--sf-text-muted)]">Amount</div>
                <div className="font-mono-num font-semibold text-right">
                  ${receipt.amountUsd.toFixed(2)} ({receipt.amountLocal.toLocaleString()} {receipt.currency})
                </div>
                <div className="text-[var(--sf-text-muted)]">Offline Allowance</div>
                <div className="font-semibold text-right text-[#22C55E]">10 Movies · 10 Series Seasons</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setShowSubModal(false);
              }}
              className="w-full rounded-lg bg-[#E50914] py-3 text-sm font-semibold text-white"
            >
              {lang === 'fr' ? 'Commencer à Regarder' : 'Start Watching Now'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="mt-5 space-y-5">
            {/* Plan Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLANS.map((plan) => {
                const active = selectedPlan === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlan(plan.id)}
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      active
                        ? 'border-[#E50914] bg-[#E50914]/15'
                        : 'border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm">{planLabel(plan.id)}</span>
                      <span className="font-mono-num font-bold text-sm text-[#E50914]">{plan.usd}</span>
                    </div>
                    <div className="text-xs text-[var(--sf-text-muted)] mt-1 tabular-nums">
                      {plan.ugx} · {plan.days} {plan.days === 1 ? 'day' : 'days'}
                    </div>
                    {plan.featured && (
                      <div className="text-[11px] font-semibold text-[#22C55E] mt-1.5">
                        Recommended · 5 Streams · 10 Movies + 10 Seasons Offline
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--sf-text-muted)]">Payment Method</div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mtn_momo')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-3 text-xs font-semibold min-h-[58px] ${
                    paymentMethod === 'mtn_momo'
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-white'
                      : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-[#F59E0B]" />
                  <span>{t('payWithMtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('airtel_money')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-3 text-xs font-semibold min-h-[58px] ${
                    paymentMethod === 'airtel_money'
                      ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                      : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-[#E50914]" />
                  <span>{t('payWithAirtel')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-3 text-xs font-semibold min-h-[58px] ${
                    paymentMethod === 'card'
                      ? 'border-[#22C55E] bg-[#22C55E]/15 text-white'
                      : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-[#22C55E]" />
                  <span>{t('payWithCard')}</span>
                </button>
              </div>
            </div>

            {/* Admin-configurable Official Deposit Instructions */}
            <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] p-4 text-xs space-y-1">
              <div className="font-semibold text-[var(--sf-text)]">{t('depositInstructions')}</div>
              {paymentMethod === 'mtn_momo' && (
                <p className="text-[var(--sf-text-muted)]">
                  MTN MoMo: <strong className="font-mono-num text-white">{settings.mtnMomoNumber}</strong> ({settings.mtnAccountName})
                </p>
              )}
              {paymentMethod === 'airtel_money' && (
                <p className="text-[var(--sf-text-muted)]">
                  Airtel Money: <strong className="font-mono-num text-white">{settings.airtelMoneyNumber}</strong> ({settings.airtelAccountName})
                </p>
              )}
              {paymentMethod === 'card' && (
                <p className="text-[var(--sf-text-muted)]">
                  Gateway: <strong className="text-white">{settings.cardGatewayLabel}</strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--sf-text-muted)]">
                  {paymentMethod === 'card'
                    ? 'Card Last 4 Digits / Billing Ref'
                    : 'Your Mobile Money Phone Number'}
                </label>
                <input
                  type="text"
                  required
                  value={phoneOrLast4}
                  onChange={(e) => setPhoneOrLast4(e.target.value)}
                  placeholder={paymentMethod === 'card' ? '4242' : '0778612875'}
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E50914]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--sf-text-muted)]">
                  {t('promoCode')}
                </label>
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="WELCOME10 / HOLIDAY25"
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm uppercase font-mono-num focus:outline-none focus:border-[#E50914]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--sf-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={autoRenew}
                onChange={(e) => setAutoRenew(e.target.checked)}
                className="accent-[#E50914]"
              />
              <span>
                {lang === 'fr'
                  ? 'Renouvellement automatique (annulable à tout moment)'
                  : 'Enable automatic renewal (cancel anytime; access remains until expiry)'}
              </span>
            </label>

            {error && (
              <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] disabled:opacity-60 py-3 text-sm font-semibold text-white min-h-[44px]"
            >
              {loading ? '...' : t('completePayment')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
