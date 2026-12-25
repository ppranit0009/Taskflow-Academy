import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { FormErrorBanner, FormFieldError } from './FormFieldError';
import {
  buildOtpAuthUrl,
  disableUserTwoFactor,
  enableUserTwoFactor,
  generateBase32Secret,
  getTwoFactorStatus,
  regenerateUserBackupCodes,
  verifyTotpToken,
  verifyUserTwoFactorChallenge,
} from '../utils/totp';
import { useToast } from '../context/ToastContext';

/**
 * Modal for enrolling in TOTP Two-Factor Authentication, viewing/downloading backup codes,
 * and disabling 2FA securely.
 */
export default function TwoFactorSetupModal({ isOpen, onClose, user, verifyPassword, onStatusChange }) {
  const toast = useToast();
  const [status, setStatus] = useState(() => getTwoFactorStatus(user?.id));
  const [secret, setSecret] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Disable / regenerate states
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [disableErrors, setDisableErrors] = useState({});
  const [regenCode, setRegenCode] = useState('');
  const [regenError, setRegenError] = useState('');

  useEffect(() => {
    if (!isOpen || !user?.id) return;
    const current = getTwoFactorStatus(user.id);
    setStatus(current);
    setBackupCodes([]);
    setVerifyCode('');
    setVerifyError('');
    setDisablePassword('');
    setDisableCode('');
    setDisableErrors({});
    setRegenCode('');
    setRegenError('');

    if (!current.enabled) {
      const nextSecret = generateBase32Secret();
      setSecret(nextSecret);
      const url = buildOtpAuthUrl({
        issuer: 'TaskFlow Academy',
        accountName: user.email ? `${user.id} (${user.email})` : user.id,
        secret: nextSecret,
      });
      QRCode.toDataURL(url, { width: 196, margin: 1 })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleCopySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedSecret(true);
      toast.success('Setup key copied to clipboard.');
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      toast.warning('Copy failed. Please select and copy the key manually.');
    }
  };

  const handleVerifyAndEnable = async (e) => {
    e.preventDefault();
    const cleaned = verifyCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      const msg = 'Enter the 6-digit code shown in your authenticator app.';
      setVerifyError(msg);
      toast.warning(msg);
      return;
    }

    const valid = await verifyTotpToken(secret, cleaned);
    if (!valid) {
      const msg = 'Code did not match. Confirm you scanned the QR code and check your device clock.';
      setVerifyError(msg);
      toast.error(msg);
      return;
    }

    const codes = await enableUserTwoFactor(user.id, secret);
    const updated = getTwoFactorStatus(user.id);
    setStatus(updated);
    setBackupCodes(codes);
    setVerifyError('');
    setVerifyCode('');
    onStatusChange?.(updated);
    toast.success('Two-Factor Authentication is now enabled! Save your backup codes.', {
      title: '2FA Enabled',
    });
  };

  const handleCopyBackupCodes = async () => {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      toast.success('Backup recovery codes copied to clipboard.');
    } catch {
      toast.warning('Could not copy automatically. Download the .txt file instead.');
    }
  };

  const handleDownloadBackupCodes = () => {
    const content = [
      'TaskFlow Academy - 2FA Backup Recovery Codes',
      `User ID: ${user.id}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'Each code can be used ONCE if you lose access to your authenticator app:',
      ...backupCodes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `taskflow-2fa-backup-${user.id}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success('Backup codes downloaded.');
  };

  const handleRegenerateCodes = async (e) => {
    e.preventDefault();
    const cleaned = regenCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      const msg = 'Enter your current 6-digit authenticator code to regenerate backup codes.';
      setRegenError(msg);
      toast.warning(msg);
      return;
    }

    try {
      const freshCodes = await regenerateUserBackupCodes(user.id, cleaned);
      setBackupCodes(freshCodes);
      const updated = getTwoFactorStatus(user.id);
      setStatus(updated);
      setRegenCode('');
      setRegenError('');
      onStatusChange?.(updated);
      toast.success('New backup recovery codes generated. Previous codes are now invalid.');
    } catch (err) {
      setRegenError(err.message);
      toast.error(err.message);
    }
  };

  const handleDisableTwoFactor = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!disablePassword) errs.password = 'Current password is required.';
    if (!disableCode.trim()) errs.code = 'Enter your 6-digit authenticator code or backup code.';
    if (Object.keys(errs).length > 0) {
      setDisableErrors(errs);
      toast.warning('Enter both your password and a valid 2FA code to disable 2FA.');
      return;
    }

    if (!verifyPassword(disablePassword)) {
      const msg = 'Incorrect password.';
      setDisableErrors({ password: msg });
      toast.error(msg);
      return;
    }

    const challenge = await verifyUserTwoFactorChallenge(user.id, disableCode.trim());
    if (!challenge.valid) {
      const msg = challenge.error || 'Invalid 2FA code.';
      setDisableErrors({ code: msg });
      toast.error(msg);
      return;
    }

    disableUserTwoFactor(user.id);
    const updated = getTwoFactorStatus(user.id);
    setStatus(updated);
    setBackupCodes([]);
    setDisablePassword('');
    setDisableCode('');
    setDisableErrors({});
    onStatusChange?.(updated);
    toast.info('Two-Factor Authentication has been disabled for your account.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${status.enabled ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'}`}>
              {status.enabled ? <ShieldCheck className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Two-Factor Authentication (2FA)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Protects {user.name} ({user.id}) even if your password is stolen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close 2FA modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Newly generated Backup Codes */}
          {backupCodes.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 space-y-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                    Save Your One-Time Backup Recovery Codes
                  </h3>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    Store these safely. Each code works once if you lose your phone.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {backupCodes.map((bCode) => (
                  <div
                    key={bCode}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 font-mono text-sm font-semibold text-center text-slate-800 dark:text-slate-100 select-all"
                  >
                    {bCode}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyBackupCodes}
                  className="flex-1 py-2 px-3 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-slate-700 flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy All
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackupCodes}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .txt
                </button>
              </div>
            </div>
          )}

          {!status.enabled ? (
            /* Enrollment Flow */
            <form onSubmit={handleVerifyAndEnable} noValidate className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>1. Scan QR code in Google Authenticator, Authy, or Microsoft Authenticator</span>
                </div>

                {qrDataUrl && (
                  <div className="flex justify-center">
                    <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
                      <img src={qrDataUrl} alt="Two-factor authentication QR code" className="w-44 h-44" />
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Or enter this setup key manually:
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-800 dark:text-slate-200 break-all select-all">
                      {secret}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs font-semibold flex items-center gap-1"
                    >
                      {copiedSecret ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedSecret ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  2. Enter the 6-digit code from your authenticator app
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={verifyCode}
                  onChange={(e) => {
                    setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (verifyError) setVerifyError('');
                  }}
                  aria-invalid={Boolean(verifyError)}
                  placeholder="000000"
                  className={`w-full px-4 py-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-lg tracking-widest text-center focus:outline-none focus:ring-2 ${
                    verifyError
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-500'
                  }`}
                />
                <FormFieldError message={verifyError} />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-lg shadow-indigo-500/25 transition-all"
              >
                Verify & Enable 2FA
              </button>
            </form>
          ) : (
            /* Active 2FA Management */
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    2FA Protection Active
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                    Backup codes remaining: <strong>{status.backupCodesRemaining}</strong>
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
                  Enabled
                </span>
              </div>

              {/* Regenerate Backup Codes */}
              <form onSubmit={handleRegenerateCodes} noValidate className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-indigo-500" />
                  Regenerate Backup Codes
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={regenCode}
                    onChange={(e) => {
                      setRegenCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (regenError) setRegenError('');
                    }}
                    placeholder="6-digit code"
                    aria-invalid={Boolean(regenError)}
                    className={`flex-1 px-3 py-2 rounded-lg border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 ${
                      regenError ? 'border-red-500 focus:ring-red-500' : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-500'
                    }`}
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Generate New
                  </button>
                </div>
                <FormFieldError message={regenError} />
              </form>

              {/* Disable 2FA */}
              <form onSubmit={handleDisableTwoFactor} noValidate className="p-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/10 space-y-3">
                <h3 className="text-sm font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Disable Two-Factor Authentication
                </h3>
                <FormErrorBanner
                  message={Object.values(disableErrors).some(Boolean) ? 'Verify your password and 2FA code to disable protection.' : ''}
                />
                <div>
                  <input
                    type="password"
                    value={disablePassword}
                    onChange={(e) => {
                      setDisablePassword(e.target.value);
                      if (disableErrors.password) setDisableErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    placeholder="Current Password"
                    aria-invalid={Boolean(disableErrors.password)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 ${
                      disableErrors.password ? 'border-red-500 focus:ring-red-500' : 'border-slate-200 dark:border-slate-700 focus:ring-red-500'
                    }`}
                  />
                  <FormFieldError message={disableErrors.password} />
                </div>
                <div>
                  <input
                    type="text"
                    value={disableCode}
                    onChange={(e) => {
                      setDisableCode(e.target.value.toUpperCase());
                      if (disableErrors.code) setDisableErrors((prev) => ({ ...prev, code: '' }));
                    }}
                    placeholder="6-digit authenticator code or backup code"
                    aria-invalid={Boolean(disableErrors.code)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 ${
                      disableErrors.code ? 'border-red-500 focus:ring-red-500' : 'border-slate-200 dark:border-slate-700 focus:ring-red-500'
                    }`}
                  />
                  <FormFieldError message={disableErrors.code} />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
                >
                  Disable 2FA
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
