import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'title' | 'pause' | 'hud';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'title' }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Hide automatically when already running as an installed Home Screen app
  if (isInstalled) {
    return null;
  }

  const gameUrl = typeof window !== 'undefined' ? window.location.origin + '/' : '';

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(gameUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={isInstallable ? 'Install THAR 4x4 App on Home Screen' : 'Add THAR 4x4 to Home Screen'}
        className={
          variant === 'hud'
            ? 'flex h-9 sm:h-11 items-center gap-1 rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-2 sm:px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/30 whitespace-nowrap'
            : variant === 'title'
            ? 'flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/55 bg-emerald-500/15 px-4 text-sm font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25 whitespace-nowrap shadow-lg'
            : 'flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 text-sm font-bold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className={variant === 'hud' ? 'hidden sm:inline whitespace-nowrap' : 'whitespace-nowrap'}>
          {isInstallable ? 'Install App' : variant === 'hud' ? 'Install' : 'Install / Add to Home Screen'}
        </span>
      </button>

      {showGuide && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-stone-950/88 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-stone-900 p-5 text-left text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-emerald-400" />
                <h3 id="pwa-guide-title" className="font-display text-lg font-bold text-white">
                  Home Screen par Install karein
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-800 text-stone-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-stone-300">
                <li>1. Game ko iPhone/iPad ke Safari browser mein open karein.</li>
                <li>2. Neeche Share button par tap karein.</li>
                <li>3. &quot;Add to Home Screen&quot; chunein aur Add dabaye.</li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm text-stone-300">
                {isInIframe && (
                  <li>
                    1. AI Studio ke andar seedha install popup nahi aata — pehle neeche <b>Open in Chrome</b> dabayein ya apna <b>Published link</b> Chrome mein kholein.
                  </li>
                )}
                <li>
                  {isInIframe ? '2.' : '1.'} Chrome ke upar-daayein <b>3 dots (⋮)</b> menu par tap karein.
                </li>
                <li>
                  {isInIframe ? '3.' : '2.'} <b>&quot;Install app&quot;</b> ya <b>&quot;Add to Home screen&quot;</b> par click karein — game app ban kar Home Screen par aa jayega.
                </li>
              </ol>
            )}

            <div className="mt-4 flex gap-2">
              <a
                href={gameUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in Chrome</span>
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-stone-800 px-3 text-xs font-bold text-stone-200 hover:bg-stone-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-3 h-10 w-full rounded-xl bg-amber-500 font-display text-sm font-bold text-stone-950 hover:bg-amber-400"
            >
              Samajh Gaya
            </button>
          </div>
        </div>
      )}
    </>
  );
};
