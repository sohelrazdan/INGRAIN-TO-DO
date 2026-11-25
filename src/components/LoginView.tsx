import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from './BrandMark';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export const LoginView: React.FC = () => {
  const { initialized, setupAdmin, loginWithPin } = useApp();

  // Sign-in PIN state
  const [pin, setPin] = useState('');
  const pinRef = useRef('');
  const busyRef = useRef(false);

  // First-time Admin setup state
  const [adminName, setAdminName] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const updatePin = useCallback((next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, 6);
    pinRef.current = clean;
    setPin(clean);
  }, []);

  const submitPinLogin = useCallback(
    async (candidate?: string) => {
      if (busyRef.current) return;
      const value = (candidate ?? pinRef.current).replace(/\D/g, '');
      if (value.length !== 6) {
        setError('Please enter your 6-digit PIN.');
        return;
      }

      setError('');
      busyRef.current = true;
      setBusy(true);
      const res = await loginWithPin(value);
      busyRef.current = false;
      setBusy(false);

      if (!res.ok) {
        setError(res.error || 'Incorrect PIN. Please try again.');
        updatePin('');
      }
    },
    [loginWithPin, updatePin]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (busyRef.current) return;
      if (pinRef.current.length >= 6) return;
      setError('');
      updatePin(pinRef.current + digit);
    },
    [updatePin]
  );

  const handleBackspace = useCallback(() => {
    if (busyRef.current) return;
    if (pinRef.current.length === 0) return;
    setError('');
    updatePin(pinRef.current.slice(0, -1));
  }, [updatePin]);

  const handleClear = useCallback(() => {
    if (busyRef.current) return;
    setError('');
    updatePin('');
  }, [updatePin]);

  // Support physical keyboard input seamlessly on desktop when on PIN login screen
  useEffect(() => {
    if (!initialized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Enter') {
        e.preventDefault();
        void submitPinLogin();
        return;
      }
      if (isInputFocused) return;

      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [initialized, handleDigit, handleBackspace, handleClear, submitPinLogin]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (adminName.trim().length < 2) {
      setError('Please enter the administrator name.');
      return;
    }
    if (!/^\d{6}$/.test(setupPin)) {
      setError('Administrator PIN must be exactly 6 numerical digits.');
      return;
    }
    if (setupPin !== confirmPin) {
      setError('PINs do not match.');
      return;
    }

    setBusy(true);
    const res = await setupAdmin({ name: adminName.trim(), pin: setupPin });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Could not complete setup.');
    }
  };

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0B1120] p-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 sm:p-7 shadow-xs">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandMark size="lg" showSubtitle />
            <h1 className="mt-5 text-lg font-bold tracking-tight text-[#101828] dark:text-slate-50">
              First-Time Admin Setup
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Create the first Administrator account with a unique 6-digit PIN.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSetupSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="admin-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Administrator Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-name"
                  type="text"
                  required
                  autoFocus
                  maxLength={100}
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="e.g. Rajesh Patel"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-pin" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                6-Digit PIN
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="new-password"
                  value={setupPin}
                  onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6 digits"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm tracking-[0.35em] font-mono text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-pin-confirm" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Confirm 6-Digit PIN
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="new-password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Re-enter 6 digits"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm tracking-[0.35em] font-mono text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4338CA] transition-colors disabled:opacity-60 mt-1"
            >
              {busy ? 'Creating Account...' : 'Create Admin Account'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0B1120] p-4">
      <div className="w-full max-w-[360px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 shadow-xs">
        <div className="flex flex-col items-center text-center">
          <BrandMark size="lg" showSubtitle />
          <h1 className="mt-5 text-base font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Enter 6-Digit PIN
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Use your employee PIN to unlock iTask
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPinLogin();
          }}
          className="mt-5 space-y-4"
        >
          {/* Masked 6-digit PIN indicator + direct keyboard input */}
          <div>
            <label htmlFor="pin-input" className="sr-only">
              6-Digit Employee PIN
            </label>
            <div className="relative">
              <div
                aria-hidden="true"
                className="grid grid-cols-6 gap-2 select-none"
              >
                {[0, 1, 2, 3, 4, 5].map((index) => {
                  const filled = index < pin.length;
                  const activeSlot = index === pin.length && pin.length < 6;
                  return (
                    <div
                      key={index}
                      className={`h-11 rounded-lg border flex items-center justify-center transition-colors ${
                        error
                          ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                          : activeSlot
                          ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/15 bg-white dark:bg-slate-900'
                          : filled
                          ? 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full transition-transform duration-100 ${
                          filled ? 'bg-[#101828] dark:bg-white scale-100' : 'bg-transparent scale-0'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Transparent keyboard-accessible input overlaying the 6 boxes */}
              <input
                id="pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                aria-label="6-Digit Employee PIN"
                value={pin}
                onChange={(e) => {
                  setError('');
                  updatePin(e.target.value);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 text-center"
            >
              {error}
            </div>
          )}

          {/* Modern Numerical Keypad */}
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="PIN Keypad">
            {KEYPAD_DIGITS.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={busy}
                onClick={() => handleDigit(digit)}
                className="h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-base font-semibold text-[#101828] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all tabular-nums disabled:opacity-50"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              disabled={busy || pin.length === 0}
              onClick={handleClear}
              className="h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all disabled:opacity-40"
            >
              Clear
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleDigit('0')}
              className="h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-base font-semibold text-[#101828] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all tabular-nums disabled:opacity-50"
            >
              0
            </button>

            <button
              type="button"
              aria-label="Backspace"
              disabled={busy || pin.length === 0}
              onClick={handleBackspace}
              className="h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all flex items-center justify-center disabled:opacity-40"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || pin.length !== 6}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4338CA] transition-colors disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {busy ? 'Verifying...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
};
