export const APP_ENV = (() => {
  const configured = import.meta.env.VITE_APP_ENV;
  if (configured) return configured;

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('staging') || host.includes('preview')) {
      return 'staging';
    }
  }

  return import.meta.env.MODE === 'production' ? 'production' : 'development';
})();

export const IS_STAGING = APP_ENV === 'staging' || APP_ENV === 'preview';

export function getScopedEnvKey(key) {
  return IS_STAGING ? `staging:${key}` : key;
}
