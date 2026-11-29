import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  installLabel: string;
  openLabel: string;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  installLabel,
  openLabel,
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22C55E] whitespace-nowrap shrink-0">
        <Smartphone className="w-3.5 h-3.5" />
        {openLabel}
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
        }`}
        title={installLabel}
      >
        <Download className="w-3.5 h-3.5 text-[#E50914]" />
        <span>{installLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#1A1A1A] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold">Install StreamFlix App</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#B3B3B3]">
              {isIOS ? (
                <>
                  <p className="text-white font-medium">iPhone / iPad (Safari):</p>
                  <p>1. Tap the <strong>Share</strong> icon in your Safari toolbar.</p>
                  <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                  <p>3. Launch StreamFlix directly from your home screen in standalone mode.</p>
                </>
              ) : (
                <>
                  <p className="text-white font-medium">Android, Desktop &amp; Tablet:</p>
                  <p>
                    Open your browser menu (three dots or address-bar install icon) and select{' '}
                    <strong className="text-white">Install StreamFlix</strong> or{' '}
                    <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                  <p>
                    Once installed, StreamFlix opens as a dedicated app on your phone, tablet, laptop, or Smart TV browser.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full rounded-lg bg-[#E50914] py-2.5 text-sm font-semibold text-white hover:bg-[#f41824] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-black shadow-lg">
      <span>Offline Mode — Cached StreamFlix catalog active</span>
    </div>
  );
};
