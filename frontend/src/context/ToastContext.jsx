import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const TOAST_VARIANTS = {
  success: {
    icon: CheckCircle2,
    container:
      'bg-white/95 dark:bg-slate-900/95 border-emerald-200 dark:border-emerald-800/80 text-slate-900 dark:text-slate-100 shadow-emerald-500/15',
    badge: 'bg-emerald-500 text-white',
    titleColor: 'text-emerald-700 dark:text-emerald-300',
    defaultTitle: 'Success',
  },
  error: {
    icon: AlertCircle,
    container:
      'bg-white/95 dark:bg-slate-900/95 border-red-200 dark:border-red-800/80 text-slate-900 dark:text-slate-100 shadow-red-500/15',
    badge: 'bg-red-500 text-white',
    titleColor: 'text-red-700 dark:text-red-300',
    defaultTitle: 'Error',
  },
  warning: {
    icon: AlertTriangle,
    container:
      'bg-white/95 dark:bg-slate-900/95 border-amber-200 dark:border-amber-800/80 text-slate-900 dark:text-slate-100 shadow-amber-500/15',
    badge: 'bg-amber-500 text-white',
    titleColor: 'text-amber-700 dark:text-amber-300',
    defaultTitle: 'Warning',
  },
  info: {
    icon: Info,
    container:
      'bg-white/95 dark:bg-slate-900/95 border-indigo-200 dark:border-indigo-800/80 text-slate-900 dark:text-slate-100 shadow-indigo-500/15',
    badge: 'bg-indigo-500 text-white',
    titleColor: 'text-indigo-700 dark:text-indigo-300',
    defaultTitle: 'Info',
  },
};

const MAX_TOASTS = 5;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (type, message, options = {}) => {
      if (!message) return null;

      const variant = TOAST_VARIANTS[type] ? type : 'info';
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const defaultDuration = variant === 'error' || variant === 'warning' ? 5000 : 3800;
      const duration = options.duration ?? defaultDuration;
      const title = options.title ?? TOAST_VARIANTS[variant].defaultTitle;

      setToasts((prev) => {
        const next = [...prev, { id, type: variant, title, message }];
        if (next.length > MAX_TOASTS) {
          const removed = next.shift();
          const oldTimer = timersRef.current.get(removed.id);
          if (oldTimer) {
            clearTimeout(oldTimer);
            timersRef.current.delete(removed.id);
          }
        }
        return next;
      });

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const api = useMemo(
    () => ({
      showToast,
      dismissToast,
      clearToasts,
      success: (message, options) => showToast('success', message, options),
      error: (message, options) => showToast('error', message, options),
      warning: (message, options) => showToast('warning', message, options),
      info: (message, options) => showToast('info', message, options),
    }),
    [showToast, dismissToast, clearToasts]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[9999] flex flex-col gap-3 pointer-events-none"
      >
        {toasts.map((item) => {
          const config = TOAST_VARIANTS[item.type] || TOAST_VARIANTS.info;
          const Icon = config.icon;
          const isAlert = item.type === 'error' || item.type === 'warning';

          return (
            <div
              key={item.id}
              role={isAlert ? 'alert' : 'status'}
              style={{ animation: 'toastSlideIn 0.25s ease-out forwards' }}
              className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl border shadow-xl backdrop-blur-md ${config.container}`}
            >
              <div className={`p-1.5 rounded-full flex-shrink-0 mt-0.5 ${config.badge}`}>
                <Icon className="w-4 h-4" />
              </div>

              <div className="flex-1 min-w-0">
                <p className={`text-xs font-bold uppercase tracking-wide ${config.titleColor}`}>
                  {item.title}
                </p>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
