import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="inline-flex items-center gap-2 text-sm font-medium text-[#10B981]">
          <CheckCircle2 className="w-4 h-4" />
          Installed as standalone application
        </div>
      );
    }
    return null;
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
        className={
          variant === 'settings'
            ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4F46E5] transition-colors whitespace-nowrap shrink-0'
            : 'w-full flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3 py-2 text-xs font-semibold text-[#101828] dark:text-slate-100 hover:bg-[#EEF2FF] dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 text-[#6366F1] shrink-0" />
        <span>{isIOS ? 'Install iTask on iOS' : 'Install iTask'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#6366F1]/20 flex items-center justify-center text-[#6366F1]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="pwa-install-title" className="text-base font-bold text-[#101828] dark:text-slate-100">
                    Install iTask Application
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Standalone desktop & mobile PWA
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close installation guide"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
                <li>
                  Tap the <span className="inline-flex items-center gap-1 font-semibold text-[#101828] dark:text-white"><Share className="w-3.5 h-3.5" /> Share</span> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#101828] dark:text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-[#101828] dark:text-white">Add</strong> to launch iTask in standalone mode.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
                <li>
                  Open iTask in <strong className="text-[#101828] dark:text-white">Google Chrome</strong> or <strong className="text-[#101828] dark:text-white">Microsoft Edge</strong> over HTTPS.
                </li>
                <li>
                  Click the <strong className="text-[#101828] dark:text-white">Install icon</strong> in the browser address bar (or browser menu → <em>Install iTask</em>).
                </li>
                <li>
                  Confirm to launch iTask in its own dedicated window with offline access and push reminders.
                </li>
              </ol>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-[#101828] dark:bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
