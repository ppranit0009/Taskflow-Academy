import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { FormErrorBanner, FormFieldError } from './FormFieldError';
import { getTwoFactorStatus, verifyUserTwoFactorChallenge } from '../utils/totp';
import { useToast } from '../context/ToastContext';

/**
 * Second-factor verification step displayed after password verification when 2FA is enabled.
 */
export default function TwoFactorChallenge({ pendingUser, onVerified, onCancel }) {
  const toast = useToast();
  const [useBackupMode, setUseBackupMode] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(() => getTwoFactorStatus(pendingUser?.id).remainingLockSeconds || 0);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const handleCodeChange = (value) => {
    if (useBackupMode) {
      setCode(value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9));
    } else {
      setCode(value.replace(/\D/g, '').slice(0, 6));
    }
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (lockSeconds > 0) {
      const msg = `Verification locked. Please wait ${lockSeconds} seconds.`;
      setError(msg);
      toast.warning(msg);
      return;
    }

    const cleaned = code.trim();
    if (!useBackupMode && !/^\d{6}$/.test(cleaned)) {
      const msg = 'Enter the 6-digit code from your authenticator app.';
      setError(msg);
      toast.warning(msg);
      return;
    }

    if (useBackupMode && cleaned.replace(/[^A-Z0-9]/g, '').length !== 8) {
      const msg = 'Enter a valid 8-character backup recovery code (e.g., XXXX-XXXX).';
      setError(msg);
      toast.warning(msg);
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyUserTwoFactorChallenge(pendingUser.id, cleaned);
      if (!result.valid) {
        if (result.lockedSeconds) {
          setLockSeconds(result.lockedSeconds);
        }
        setError(result.error || 'Invalid verification code.');
        toast.error(result.error || '2FA verification failed.');
        return;
      }

      if (result.usedBackup) {
        toast.warning('Signed in using a one-time backup recovery code. Consider regenerating codes if low.', {
          title: 'Backup Code Used',
        });
      }
      onVerified();
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors px-4">
      <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center text-sm text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to Sign In
        </button>

        <div className="text-center mb-6">
          <div className="bg-emerald-600 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/20">
            <ShieldCheck className="text-white w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
            Two-Factor Verification
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Verifying sign-in for <span className="font-semibold text-slate-900 dark:text-white">{pendingUser?.name}</span> ({pendingUser?.id})
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormErrorBanner
            message={
              lockSeconds > 0
                ? `Too many failed attempts. Try again in ${lockSeconds}s.`
                : error
            }
          />

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {useBackupMode ? '8-Character Backup Recovery Code' : '6-Digit Authenticator Code'}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                {useBackupMode ? (
                  <KeyRound className="h-5 w-5 text-slate-400" />
                ) : (
                  <Smartphone className="h-5 w-5 text-slate-400" />
                )}
              </div>
              <input
                type="text"
                inputMode={useBackupMode ? 'text' : 'numeric'}
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                disabled={isVerifying || lockSeconds > 0}
                aria-invalid={Boolean(error)}
                placeholder={useBackupMode ? 'ABCD-2345' : '000000'}
                className={`block w-full pl-10 pr-3 py-3 border rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 font-mono text-lg tracking-widest text-center focus:outline-none focus:ring-2 transition-all ${
                  error
                    ? 'border-red-500 focus:ring-red-500'
                    : 'border-slate-200 dark:border-slate-700 focus:ring-emerald-500'
                }`}
              />
            </div>
            <FormFieldError message={error} />
          </div>

          <button
            type="submit"
            disabled={isVerifying || lockSeconds > 0}
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/30 transition-all"
          >
            {isVerifying
              ? 'Verifying...'
              : lockSeconds > 0
                ? `Locked (${lockSeconds}s)`
                : 'Verify & Sign In'}
          </button>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setUseBackupMode((prev) => !prev);
                setCode('');
                setError('');
              }}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              {useBackupMode
                ? 'Use authenticator app code instead'
                : 'Lost your phone? Use a backup recovery code'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
