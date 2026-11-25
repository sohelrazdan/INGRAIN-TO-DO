import React, { useEffect, useRef, useState } from 'react';
import { Delete, Eye, EyeOff, Lock } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { BrandMark } from './BrandMark';

export const AuthScreen: React.FC = () => {
  const { verifyPin } = useWorkspace();

  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [showDigits, setShowDigits] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digitsRef = useRef<string[]>(['', '', '', '']);
  const busyRef = useRef(false);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const updateDigits = (next: string[]) => {
    digitsRef.current = next;
    setDigits(next);
  };

  const submitPin = async (pinCode: string) => {
    if (busyRef.current || pinCode.length !== 4) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    const res = await verifyPin(pinCode);
    busyRef.current = false;
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Incorrect PIN. Please try again.');
      updateDigits(['', '', '', '']);
      window.setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 40);
    }
  };

  const applyDigits = (next: string[]) => {
    updateDigits(next);
    setError('');
    const joined = next.join('');
    if (joined.length === 4 && /^\d{4}$/.test(joined)) {
      void submitPin(joined);
    }
  };

  const handleDigitInput = (index: number, raw: string) => {
    if (busyRef.current) return;
    const onlyNums = raw.replace(/\D/g, '');
    if (!onlyNums) {
      const next = [...digitsRef.current];
      next[index] = '';
      updateDigits(next);
      return;
    }

    // Handle pasting or fast typing multiple digits
    if (onlyNums.length > 1) {
      const next = [...digitsRef.current];
      for (let i = 0; i < 4 && i < onlyNums.length; i++) {
        next[i] = onlyNums[i];
      }
      const nextFocus = Math.min(3, onlyNums.length);
      inputRefs.current[nextFocus]?.focus();
      applyDigits(next);
      return;
    }

    const next = [...digitsRef.current];
    next[index] = onlyNums[0];
    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
    applyDigits(next);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (busyRef.current) return;
    if (e.key === 'Backspace') {
      const current = digitsRef.current;
      if (current[index]) {
        const next = [...current];
        next[index] = '';
        updateDigits(next);
      } else if (index > 0) {
        const next = [...current];
        next[index - 1] = '';
        updateDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePadDigit = (num: string) => {
    if (busyRef.current) return;
    const current = digitsRef.current;
    const emptyIdx = current.findIndex((d) => d === '');
    if (emptyIdx === -1) return;
    const next = [...current];
    next[emptyIdx] = num;
    if (emptyIdx < 3) {
      inputRefs.current[emptyIdx + 1]?.focus();
    }
    applyDigits(next);
  };

  const handlePadBackspace = () => {
    if (busyRef.current) return;
    const current = digitsRef.current;
    let lastFilled = -1;
    for (let i = 3; i >= 0; i--) {
      if (current[i] !== '') {
        lastFilled = i;
        break;
      }
    }
    if (lastFilled === -1) return;
    const next = [...current];
    next[lastFilled] = '';
    updateDigits(next);
    setError('');
    inputRefs.current[lastFilled]?.focus();
  };

  const handlePadClear = () => {
    if (busyRef.current) return;
    updateDigits(['', '', '', '']);
    setError('');
    inputRefs.current[0]?.focus();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-7 sm:p-8 shadow-sm">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <BrandMark size="lg" />
          <div className="mt-5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5 text-[#6366F1]" />
            <span>4-Digit PIN Access</span>
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Enter PIN
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Organize. Prioritize. Achieve.
          </p>
        </div>

        {/* 4-Digit PIN Boxes */}
        <div className="mt-6">
          <div className="flex items-center justify-center gap-3" role="group" aria-label="4-digit PIN input">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={4}
                disabled={busy}
                aria-label={`PIN digit ${index + 1}`}
                value={digit}
                onChange={(e) => handleDigitInput(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className={`w-13 h-14 text-center text-xl font-bold font-mono tabular-nums rounded-xl border bg-[#F8FAFC] dark:bg-slate-900 text-[#101828] dark:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#6366F1] ${
                  error
                    ? 'border-[#EF4444] focus:ring-[#EF4444]'
                    : digit
                    ? 'border-[#6366F1]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="mt-3 flex items-center justify-center">
            <button
              type="button"
              onClick={() => setShowDigits((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#101828] dark:hover:text-slate-200 transition-colors"
            >
              {showDigits ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showDigits ? 'Hide PIN' : 'Show PIN'}
            </button>
          </div>

          {/* Inline Error or Verifying State */}
          <div className="min-h-[24px] mt-2 text-center" aria-live="polite">
            {error ? (
              <p className="text-xs font-medium text-[#EF4444]">{error}</p>
            ) : busy ? (
              <p className="text-xs font-medium text-[#6366F1]">Verifying PIN...</p>
            ) : null}
          </div>
        </div>

        {/* Tactile 3x4 Numeric Keypad */}
        <div className="mt-3 grid grid-cols-3 gap-2.5" aria-label="PIN numeric keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              disabled={busy}
              onClick={() => handlePadDigit(num)}
              className="h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 text-base font-semibold font-mono tabular-nums text-[#101828] dark:text-slate-100 hover:bg-[#EEF2FF] hover:border-[#6366F1]/40 dark:hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            disabled={busy}
            onClick={handlePadClear}
            className="h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Clear
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handlePadDigit('0')}
            className="h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 text-base font-semibold font-mono tabular-nums text-[#101828] dark:text-slate-100 hover:bg-[#EEF2FF] hover:border-[#6366F1]/40 dark:hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            0
          </button>

          <button
            type="button"
            disabled={busy}
            aria-label="Backspace"
            onClick={handlePadBackspace}
            className="h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
