import React, { useState, useEffect } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export const PWAInstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [iosTip, setIosTip] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handler);

    if (isIosNonStandalone()) {
      try {
        if (!sessionStorage.getItem('sa-ios-install-dismissed')) {
          setIosTip(true);
        }
      } catch {
        setIosTip(true);
      }
    }

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setShowBanner(false);
    }
    setDeferredPrompt(null);
  };

  if (showBanner) {
    return (
      <div className="fixed bottom-20 left-4 right-4 z-50 md:bottom-6 md:left-auto md:right-6 md:max-w-sm">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand-red/40 bg-dark-card/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-red/15 text-brand-red border border-brand-red/30">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-heading text-sm font-bold text-white uppercase tracking-wider">
                Install SportsAlgo Admin
              </h4>
              <p className="text-xs text-typography-muted">
                Add to Home Screen for standalone mobile access
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstall}
              className="rounded-full bg-brand-red px-3.5 py-1.5 font-mono text-xs font-semibold text-white hover:bg-brand-redHover transition-colors"
            >
              Install
            </button>
            <button
              type="button"
              onClick={() => setShowBanner(false)}
              aria-label="Dismiss install banner"
              className="rounded-full p-1 text-typography-faint hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (iosTip) {
    return (
      <div className="fixed bottom-20 left-4 right-4 z-50 md:hidden">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-dark-card/95 p-3.5 shadow-2xl backdrop-blur-xl text-xs">
          <div className="flex items-center gap-2.5 text-typography-muted">
            <Share className="h-4 w-4 shrink-0 text-brand-red" />
            <span>
              Install on iPhone: tap <strong className="text-white">Share</strong> then{' '}
              <strong className="text-white">Add to Home Screen</strong>.
            </span>
          </div>
          <button
            type="button"
            aria-label="Dismiss iOS install tip"
            onClick={() => {
              setIosTip(false);
              try {
                sessionStorage.setItem('sa-ios-install-dismissed', '1');
              } catch {
                // ignore
              }
            }}
            className="p-1 text-typography-faint hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
